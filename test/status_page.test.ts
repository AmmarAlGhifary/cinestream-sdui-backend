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
        expect(html).toContain('<p id="status-message">Status unavailable.</p>');
        expect(html).toContain('<dl id="status-details" hidden>');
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

/** Run the page script against a stand-in for the few elements it touches. */
async function runScript(fetch: () => Promise<unknown>) {
    const elements = new Map<string, { textContent: string; hidden: boolean }>();
    const getElementById = (id: string) => {
        expect(html).toContain(`id="${id}"`);
        if (!elements.has(id)) {
            elements.set(id, {
                textContent: id === 'status-message' ? 'Status unavailable.' : '',
                hidden: id === 'status-details',
            });
        }
        return elements.get(id)!;
    };
    const request = vi.fn(fetch);

    runInNewContext(read('index.js'), { document: { getElementById }, fetch: request, AbortSignal });
    await new Promise((resolve) => setTimeout(resolve, 0));

    return { request, element: getElementById };
}

const health = (body: unknown, ok = true) => async () => ({ ok, json: async () => body });

describe('public/index.js', () => {
    it('shows the health check result', async () => {
        const { request, element } = await runScript(health({ status: 'ok', version: '1.3.0', maintenance: false }));

        expect(request.mock.calls[0]).toEqual(['/api/index', expect.objectContaining({ cache: 'no-store' })]);
        expect(element('status-service').textContent).toBe('Running');
        expect(element('status-version').textContent).toBe('1.3.0');
        expect(element('status-maintenance').textContent).toBe('Off');
        expect(element('status-details').hidden).toBe(false);
        expect(element('status-message').hidden).toBe(true);
    });

    it('shows maintenance mode', async () => {
        const { element } = await runScript(health({ status: 'ok', version: '1.3.0', maintenance: true }));

        expect(element('status-maintenance').textContent).toMatch(/^On/);
    });

    it.each<[string, () => Promise<unknown>]>([
        ['the request fails', async () => Promise.reject(new TypeError('offline'))],
        ['the response is an error', health({}, false)],
        ['the body is not JSON', async () => ({ ok: true, json: async () => JSON.parse('<html>') })],
        ['a field is missing', health({ status: 'ok', version: '1.3.0' })],
        ['the body is null', health(null)],
    ])('stays unavailable when %s', async (_label, fetch) => {
        const { element } = await runScript(fetch);

        expect(element('status-message').textContent).toBe('Status unavailable.');
        expect(element('status-details').hidden).toBe(true);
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
