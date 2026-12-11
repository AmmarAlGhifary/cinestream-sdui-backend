import { existsSync, readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import vercelConfig from '../vercel.json';

const publicFile = (name: string) => new URL(`../public/${name}`, import.meta.url);
const read = (name: string) => readFileSync(publicFile(name), 'utf8');

const html = read('index.html');

/** Every `<tag ...>` opening tag in the page. */
const tags = (name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

describe('public/index.html', () => {
    it('declares its language, viewport and title', () => {
        expect(attribute(tags('html')[0], 'lang')).toBe('en');
        expect(tags('meta').map((tag) => attribute(tag, 'name'))).toContain('viewport');
        expect(html).toMatch(/<title>CineStream SDUI Backend<\/title>/);
    });

    it('has one h1 and the page landmarks', () => {
        expect(tags('h1')).toHaveLength(1);
        for (const landmark of ['header', 'main', 'footer']) {
            expect(tags(landmark)).toHaveLength(1);
        }
    });

    it('loads only its own files, which exist', () => {
        const loaded = [
            ...tags('script').map((tag) => attribute(tag, 'src')),
            ...tags('link').map((tag) => attribute(tag, 'href')),
            ...tags('img').map((tag) => attribute(tag, 'src')),
            ...tags('img').map((tag) => attribute(tag, 'srcset')?.replace(/ 2x$/, '')),
        ];

        expect(loaded.sort()).toEqual([
            '/apple-touch-icon.png',
            '/favicon-16.png',
            '/favicon-32.png',
            '/favicon-48.png',
            '/favicon.ico',
            '/index.css',
            '/index.js',
            '/logo-2x.png',
            '/logo.png',
        ]);
        expect(loaded.every((path) => existsSync(publicFile(path!.slice(1))))).toBe(true);
    });

    it('has nothing inline that the content security policy would block', () => {
        expect(html).not.toMatch(/<style\b|\sstyle=|\son[a-z]+=/);
        expect(html).toMatch(/<script src="\/index\.js" defer><\/script>/);
        expect(tags('script')).toHaveLength(1);
    });

    it('says the status is unavailable until a script says otherwise', () => {
        expect(html).toContain('<div id="status" role="status" aria-live="polite">');
        expect(html).toContain('<p id="status-message" class="pill">Status unavailable.</p>');
        expect(html).toContain('<div id="status-details" hidden>');
        expect(html).toContain('href="/api/index"');
    });

    it('lists every endpoint', () => {
        const listed = [...html.matchAll(/<span class="method">(\w+)<\/span> <code>(\/api(?:\/[a-z0-9_]+)+)/g)].map(
            ([, method, path]) => `${method} ${path}`,
        );

        expect(listed).toEqual([
            'GET /api/home',
            'GET /api/movie_detail_screen',
            'GET /api/movie_list_screen',
            'GET /api/search',
            'GET /api/account_screen',
            'GET /api/v1/playback',
            'POST /api/auth/request_token',
            'POST /api/auth/session',
            'DELETE /api/auth/session',
            'POST /api/favorite',
        ]);
        for (const [, path] of listed.map((entry) => entry.split(' '))) {
            expect(existsSync(new URL(`..${path}.ts`, import.meta.url))).toBe(true);
        }
    });

    it('shows the logo with its name as the alternative text', () => {
        expect(tags('img')).toHaveLength(1);
        expect(attribute(tags('img')[0], 'alt')).toBe('CineStream');
    });

    it.each<[string, number, number]>([
        ['logo.png', 82, 72],
        ['logo-2x.png', 164, 144],
        ['favicon-16.png', 16, 16],
        ['favicon-32.png', 32, 32],
        ['favicon-48.png', 48, 48],
        ['apple-touch-icon.png', 180, 180],
    ])('has %s at %i by %i', (name, width, height) => {
        // A PNG starts with its signature, then the IHDR chunk: width and height.
        const png = readFileSync(publicFile(name));

        expect(png.subarray(1, 4).toString()).toBe('PNG');
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
    });

    it('holds the three icon sizes in favicon.ico', () => {
        const ico = readFileSync(publicFile('favicon.ico'));
        const count = ico.readUInt16LE(4);

        expect(Array.from({ length: count }, (_, i) => ico.readUInt8(6 + 16 * i))).toEqual([16, 32, 48]);
    });

    it('stays small and self-contained', () => {
        const files = ['index.html', 'index.css', 'index.js'];
        const bytes = files.reduce((total, name) => total + statSync(publicFile(name)).size, 0);

        expect(bytes).toBeLessThan(15 * 1024);
        expect(read('index.css')).not.toMatch(/@import|url\(|gradient/);
    });
});

interface FakeElement {
    textContent: string;
    className: string;
    hidden: boolean;
    attributes: Record<string, string>;
    setAttribute(name: string, value: string): void;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Run the page script against a stand-in for the few elements and browser APIs it touches. */
async function runScript(fetch: () => Promise<unknown>, visibilityState = 'visible') {
    const elements = new Map<string, FakeElement>();
    const getElementById = (id: string) => {
        const tag = new RegExp(`<[a-z]+\\b[^>]*\\sid="${id}"[^>]*>`).exec(html)?.[0];
        expect(tag).toBeDefined();
        if (!elements.has(id)) {
            elements.set(id, {
                textContent: id === 'status-message' ? 'Status unavailable.' : '',
                className: attribute(tag!, 'class') ?? '',
                hidden: /\shidden\b/.test(tag!),
                attributes: {},
                setAttribute(name, value) {
                    this.attributes[name] = value;
                },
            });
        }
        return elements.get(id)!;
    };
    let onVisibilityChange = () => {};
    const document = {
        getElementById,
        visibilityState,
        addEventListener: (_name: string, listener: () => void) => (onVisibilityChange = listener),
    };
    const timers = new Map<number, { run: () => unknown; delay: number }>();
    let timerId = 0;
    let clock = 0;
    const request = vi.fn(fetch);

    runInNewContext(read('index.js'), {
        document,
        fetch: request,
        AbortSignal,
        performance: { now: () => (clock += 40) },
        setTimeout: (run: () => unknown, delay: number) => {
            timers.set(++timerId, { run, delay });
            return timerId;
        },
        clearTimeout: (id: number) => timers.delete(id),
    });
    await settle();

    return {
        request,
        element: getElementById,
        delays: () => [...timers.values()].map(({ delay }) => delay),
        async refresh() {
            const [[id, { run }]] = timers;
            timers.delete(id);
            run();
            await settle();
        },
        setVisibility(state: string) {
            document.visibilityState = state;
            onVisibilityChange();
        },
    };
}

const health = (body: unknown, { ok = true, vercelId = null as string | null } = {}) => async () => ({
    ok,
    headers: { get: (name: string) => (name === 'x-vercel-id' ? vercelId : null) },
    json: async () => body,
});

const running = { status: 'ok', version: '1.8.2', environment: 'production', maintenance: false };

describe('public/index.js', () => {
    it('shows the health check result', async () => {
        const { request, element } = await runScript(health(running, { vercelId: 'fra1::iad1::abcde-1700000000000-0f' }));

        expect(request.mock.calls[0]).toEqual(['/api/index', expect.objectContaining({ cache: 'no-store' })]);
        expect(element('status-message').textContent).toBe('Operational');
        expect(element('status-message').className).toBe('pill is-ok');
        expect(element('status-note').hidden).toBe(true);
        expect(element('status-version').textContent).toBe('1.8.2');
        expect(element('status-environment').textContent).toBe('production');
        expect(element('status-latency').textContent).toBe('40 ms');
        expect(element('status-region').textContent).toBe('fra1 → iad1');
        expect(element('status-region-card').hidden).toBe(false);
        expect(element('status-details').hidden).toBe(false);
        expect(element('status-checked').textContent).toMatch(/^Last checked /);
    });

    it('shows maintenance mode', async () => {
        const { element } = await runScript(health({ ...running, maintenance: true }));

        expect(element('status-message').textContent).toBe('Maintenance');
        expect(element('status-message').className).toBe('pill is-warn');
        expect(element('status-note').hidden).toBe(false);
    });

    it('leaves out what the response does not say', async () => {
        const { element } = await runScript(health({ status: 'ok', version: '1.8.2', maintenance: false }));

        expect(element('status-environment-card').hidden).toBe(true);
        expect(element('status-region-card').hidden).toBe(true);
    });

    it.each<[string, () => Promise<unknown>]>([
        ['the request fails', async () => Promise.reject(new TypeError('offline'))],
        ['the response is an error', health({}, { ok: false })],
        ['the body is not JSON', async () => ({ ok: true, headers: new Headers(), json: async () => JSON.parse('<html>') })],
        ['a field is missing', health({ status: 'ok', version: '1.8.2' })],
        ['the status is not ok', health({ ...running, status: 'degraded' })],
        ['the body is null', health(null)],
    ])('stays unavailable when %s', async (_label, fetch) => {
        const { element, delays } = await runScript(fetch);

        expect(element('status-message').textContent).toBe('Status unavailable.');
        expect(element('status-message').className).toBe('pill is-down');
        expect(element('status-details').hidden).toBe(true);
        expect(delays()).toHaveLength(1);
    });

    it('checks again later, plots the response times and recovers or fails with the result', async () => {
        const fetch = vi
            .fn()
            .mockImplementationOnce(health(running))
            .mockImplementationOnce(health(running))
            .mockRejectedValue(new TypeError('offline'));
        const page = await runScript(fetch);

        expect(page.element('status-trend').hidden).toBe(true);
        expect(page.element('status-trend-line').attributes.points).toBeUndefined();
        expect(page.delays()[0]).toBeGreaterThan(30_000);
        expect(page.delays()[0]).toBeLessThanOrEqual(60_000);

        await page.refresh();

        expect(page.element('status-trend').hidden).toBe(false);
        expect(page.element('status-trend-peak').textContent).toBe('40 ms');
        expect(page.element('status-trend-line').attributes.points).toBe('0.0,2.0 100.0,2.0');

        await page.refresh();

        expect(page.element('status-message').textContent).toBe('Status unavailable.');
        expect(page.element('status-details').hidden).toBe(true);
        expect(page.request).toHaveBeenCalledTimes(3);
    });

    it('stops checking while the page is hidden', async () => {
        const page = await runScript(health(running));

        page.setVisibility('hidden');
        expect(page.delays()).toEqual([]);

        page.setVisibility('visible');
        expect(page.delays()).toHaveLength(1);
        expect(page.request).toHaveBeenCalledTimes(1);
    });

    it('does not schedule a check for a page opened in the background', async () => {
        const page = await runScript(health(running), 'hidden');

        expect(page.request).toHaveBeenCalledTimes(1);
        expect(page.delays()).toEqual([]);
    });

    it('calls nothing but the health check', () => {
        expect(read('index.js').match(/\/api\/\w+/g)).toEqual(['/api/index']);
    });
});

describe('vercel.json', () => {
    const expected = {
        'Content-Security-Policy':
            "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
    };

    it('sends the security headers with the page and its files', () => {
        expect(vercelConfig.headers.map(({ source }) => source)).toEqual([
            '/',
            '/(index\\.html|index\\.css|index\\.js)',
        ]);
        for (const { headers } of vercelConfig.headers) {
            expect(Object.fromEntries(headers.map(({ key, value }) => [key, value]))).toEqual(expected);
        }
    });

    it('lets the static page answer the root path', () => {
        expect(vercelConfig.rewrites.map(({ source }) => source)).not.toContain('/');
    });
});
