import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/home';
import { fakeTmdb, tmdbError, tmdbFailsWith } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';
import { onTheAir, trending, tvShow, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const TRENDING = '/trending/movie/week';
const UPCOMING = '/movie/upcoming';
const TV = '/tv/on_the_air';

/** The TV row is the last two children; without it the screen ends at the upcoming carousel. */
const carouselIds = (body: any) => body.body.children.map((child: any) => child.carousel_id ?? child.type);
const tvCards = (body: any) =>
    body.body.children.find((child: any) => child.carousel_id === 'tv_carousel')?.items.map((card: any) => card.movie_id);

function respond(tv: unknown, others: Record<string, unknown> = {}) {
    fakeTmdb.respond({ [TRENDING]: trending, [UPCOMING]: upcoming, [TV]: tv, ...others });
}

beforeEach(() => fakeTmdb.reset());

describe('GET /api/home when the TV list fails', () => {
    it('is the screen without the TV row, whatever the TV request does', async () => {
        respond({ results: [] });
        const withoutRow = await invoke(handler);
        expect(withoutRow.status).toBe(200);
        expect(carouselIds(withoutRow.body)).toEqual([
            'featured_hero',
            'section_header',
            'trending_carousel',
            'section_header',
            'upcoming_carousel',
        ]);

        const failures: [string, unknown][] = [
            ['a timeout', tmdbFailsWith('ECONNABORTED')],
            ['a network error', tmdbFailsWith('ERR_NETWORK')],
            ['a 500', tmdbError(500)],
            ['a 503', tmdbError(503)],
            ['a 429', tmdbError(429)],
            ['a 404', tmdbError(404)],
            ['a rejected key', tmdbError(401, 7)],
            ['a body without results', {}],
            ['results that are not an array', { results: 'x' }],
            ['an empty body', null],
        ];
        for (const [label, tv] of failures) {
            respond(tv);

            const { status, body } = await invoke(handler);

            expect([label, status, body]).toEqual([label, 200, withoutRow.body]);
        }
    });

    it('logs a warning that names the row and no upstream detail', async () => {
        const warnings: string[] = [];
        vi.spyOn(console, 'warn').mockImplementation((line) => warnings.push(String(line)));
        respond(tmdbError(500));

        await invoke(handler);

        const warning = warnings.find((line) => line.includes('Latest TV Shows'));
        expect(warning).toContain('[WARN]');
        expect(warning).not.toMatch(/Upstream detail|api_key=test-key|test-key/);
    });

    it('does not warn when the TV list is fine', async () => {
        const warnings: string[] = [];
        vi.spyOn(console, 'warn').mockImplementation((line) => warnings.push(String(line)));
        respond({ results: [tvShow(1), tvShow(2)] });

        await invoke(handler);

        expect(warnings.filter((line) => line.includes('home tv'))).toEqual([]);
    });
});

describe('GET /api/home with malformed TV items', () => {
    it('skips them and keeps the usable shows', async () => {
        const warnings: string[] = [];
        vi.spyOn(console, 'warn').mockImplementation((line) => warnings.push(String(line)));
        respond({
            results: [
                null,
                'show',
                42,
                tvShow(1, { id: undefined }),
                tvShow(2, { id: '2' }),
                tvShow(3, { id: NaN }),
                tvShow(4, { name: undefined }),
                tvShow(5, { name: '' }),
                tvShow(6, { name: 7 }),
                tvShow(7, { poster_path: 7 }),
                tvShow(8, { poster_path: '' }),
                tvShow(9),
                tvShow(10),
            ],
        });

        const { status, body } = await invoke(handler);

        expect(status).toBe(200);
        expect(tvCards(body)).toEqual(['tv_9', 'tv_10']);
        expect(warnings.some((line) => line.includes('skipped 9/13 shows without an id or a name'))).toBe(true);
    });

    it('leaves the row out when no item is usable', async () => {
        respond({ results: [null, tvShow(1, { id: undefined }), tvShow(2, { name: undefined })] });

        const { status, body } = await invoke(handler);

        expect(status).toBe(200);
        expect(carouselIds(body)).not.toContain('tv_carousel');
    });

    it('takes the first ten usable shows, not the first ten items', async () => {
        respond({
            results: [null, tvShow(1, { id: undefined }), ...Array.from({ length: 12 }, (_, i) => tvShow(100 + i))],
        });

        const { body } = await invoke(handler);

        expect(tvCards(body)).toEqual(Array.from({ length: 10 }, (_, i) => `tv_${100 + i}`));
    });

    it('still fails the screen for a malformed movie', async () => {
        respond(onTheAir, { [TRENDING]: { results: [{ ...trending.results[0], id: undefined }] } });

        const { status, body } = await invoke(handler);

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });
});

describe('GET /api/home error precedence', () => {
    it.each<[string, Record<string, unknown>, string]>([
        ['trending fails', { [TRENDING]: tmdbError(500) }, 'UPSTREAM_ERROR'],
        ['trending times out', { [TRENDING]: tmdbFailsWith('ECONNABORTED') }, 'UPSTREAM_TIMEOUT'],
        ['upcoming is rate limited', { [UPCOMING]: tmdbError(429) }, 'RATE_LIMITED'],
        ['trending and TV fail', { [TRENDING]: tmdbFailsWith('ECONNABORTED'), [TV]: tmdbError(429) }, 'UPSTREAM_TIMEOUT'],
        ['upcoming and TV fail', { [UPCOMING]: tmdbError(429), [TV]: tmdbFailsWith('ECONNABORTED') }, 'RATE_LIMITED'],
        ['all three fail', { [TRENDING]: tmdbFailsWith('ECONNABORTED'), [UPCOMING]: tmdbError(429), [TV]: tmdbError(500) }, 'UPSTREAM_TIMEOUT'],
        ['trending and upcoming fail', { [TRENDING]: tmdbFailsWith('ECONNABORTED'), [UPCOMING]: tmdbError(429) }, 'UPSTREAM_TIMEOUT'],
    ])('returns the right error when %s', async (_label, routes, code) => {
        respond(onTheAir, routes);

        const { body } = await invoke(handler);

        expect(body).toEqual(errorBody(code as never));
    });

    it('returns the trending failure even when upcoming fails first', async () => {
        respond(onTheAir, { [TRENDING]: tmdbFailsWith('ECONNABORTED'), [UPCOMING]: tmdbError(429) });
        const release = fakeTmdb.hold(TRENDING);

        const pending = invoke(handler);
        await vi.waitFor(() => expect(fakeTmdb.requestedPaths()).toContain(UPCOMING));
        await new Promise((resolve) => setTimeout(resolve, 0));
        release();
        const { body } = await pending;

        expect(body).toEqual(errorBody('UPSTREAM_TIMEOUT'));
    });

    it('still reports an empty trending list after the upcoming list is checked', async () => {
        respond(onTheAir, { [TRENDING]: { results: [] }, [UPCOMING]: tmdbError(429) });

        const { body } = await invoke(handler);

        expect(body).toEqual(errorBody('RATE_LIMITED'));
    });

    it('fails with SERVICE_MISCONFIGURED when the key is missing, whatever TV does', async () => {
        vi.stubEnv('TMDB_API_KEY', '');
        respond(onTheAir);

        const { status, body } = await invoke(handler);

        expect(status).toBe(503);
        expect(body).toEqual(errorBody('SERVICE_MISCONFIGURED'));
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });
});

describe('GET /api/home requests', () => {
    it('sends all three at once', async () => {
        respond(onTheAir);
        const release = [TRENDING, UPCOMING, TV].map((path) => fakeTmdb.hold(path));

        const pending = invoke(handler);
        await vi.waitFor(() => expect(fakeTmdb.requestedPaths()).toEqual([UPCOMING, TRENDING, TV].sort()));
        release.forEach((open) => open());
        const { status, body } = await pending;

        expect(status).toBe(200);
        expect(tvCards(body)).toHaveLength(10);
    });

    it('waits for the TV list rather than answering without it', async () => {
        respond(onTheAir);
        const release = fakeTmdb.hold(TV);
        let answered = false;

        const pending = invoke(handler).then((response) => ((answered = true), response));
        await vi.waitFor(() => expect(fakeTmdb.requestedPaths()).toContain(TV));
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(answered).toBe(false);
        release();

        expect(tvCards((await pending).body)).toHaveLength(10);
    });

    it('gives each request the usual 8 second timeout', async () => {
        respond(onTheAir);

        await invoke(handler);

        expect(fakeTmdb.requestTimeouts()).toEqual([8000, 8000, 8000]);
    });
});
