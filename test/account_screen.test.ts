import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/account_screen';
import favoriteHandler from '../api/favorite';
import vercelConfig from '../vercel.json';
import { ERROR_CATALOG, type ErrorCode } from '../src/errors/appError';
import { SESSION, SIGNED_IN } from './helpers/account';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';

vi.mock('axios', () => import('./helpers/axiosMock'));

const ACCOUNT = '/account';
const MOVIES = '/account/548/favorite/movies';
const TV = '/account/548/favorite/tv';

const account = {
    id: 548,
    username: 'answerfan',
    name: 'Not forwarded',
    email: 'never-forwarded@example.invalid',
    avatar: { gravatar: { hash: 'fake-gravatar' }, tmdb: { avatar_path: '/avatar.jpg' } },
};

const movies = {
    page: 1,
    results: [
        { id: 42, title: 'The Answer', poster_path: '/answer.jpg' },
        { id: 7, title: 'No Poster', poster_path: null },
    ],
};

const tvShows = {
    page: 1,
    results: [
        { id: 1399, name: 'A Show', poster_path: '/show.jpg' },
        { id: 66, name: 'Posterless Show' },
    ],
};

const empty = { page: 1, results: [] };

const routes = (overrides: Record<string, unknown> = {}) => ({
    [ACCOUNT]: account,
    [MOVIES]: movies,
    [TV]: tvShows,
    ...overrides,
});

const get = (headers: Record<string, string> = SIGNED_IN, method = 'GET') =>
    invoke(handler, {}, '/', { method, headers });

/** The column children: profile, movies header, movies, TV header, TV. */
async function children(overrides: Record<string, unknown> = {}) {
    fakeTmdb.respond(routes(overrides));
    const { status, body } = await get();
    expect(status).toBe(200);
    return body.body.children;
}

/** On every response the handler itself answers; 405 and maintenance come before it. */
const NEGOTIATED = { vary: 'X-SDUI-Schema, X-Blueprint-Version', 'x-sdui-schema': '1' };

function expectError(
    response: Awaited<ReturnType<typeof invoke>>,
    code: ErrorCode,
    extra: Record<string, string> = {},
    negotiated: Record<string, string> = NEGOTIATED,
) {
    expect(response.status).toBe(ERROR_CATALOG[code].status);
    expect(response.body).toStrictEqual(errorBody(code));
    expect(response.headers).toStrictEqual({
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        ...negotiated,
        ...extra,
    });
}

beforeEach(() => fakeTmdb.reset());

describe('GET /api/account_screen', () => {
    it('returns the account screen', async () => {
        fakeTmdb.respond(routes());

        const { status, body, headers } = await get();

        expect(status).toBe(200);
        expect(headers).toStrictEqual({ ...NEGOTIATED, 'cache-control': 'private, no-store' });
        expect(body).toMatchSnapshot();
    });

    it('matches the contract exactly, in key order', async () => {
        fakeTmdb.respond(routes());

        const { body } = await get();

        const text = (value: string) => ({ type: 'text', text_content: value });
        const header = (value: string) => ({ type: 'section_header', title: text(value) });
        const carousel = (id: string, items: unknown[]) => ({
            type: 'movie_carousel',
            carousel_id: id,
            item_type: 'movie_card',
            items,
        });
        const movieCard = (id: string, poster: string | null, title: string) => ({
            type: 'movie_card',
            movie_id: id,
            poster_url: poster,
            title: text(title),
            action: { type: 'navigation_action', destination: 'movie_detail_screen', params: { movie_id: id } },
        });
        const expected = {
            type: 'screen',
            screen_id: 'account_screen',
            toolbar: {
                type: 'app_bar',
                title: { type: 'toolbar_title', text_content: 'Account', alignment: 'start', style: 'headline' },
                navigation_icon: {
                    type: 'icon_button',
                    icon_name: 'arrow_back',
                    action: { type: 'navigation_action', destination: 'back' },
                },
                actions: [],
            },
            body: {
                type: 'column',
                children: [
                    { type: 'profile_header', avatar_url: 'https://image.tmdb.org/t/p/w185/avatar.jpg', username: 'answerfan' },
                    header('Favorite movies'),
                    carousel('favorite_movies_carousel', [
                        movieCard('42', 'https://image.tmdb.org/t/p/w500/answer.jpg', 'The Answer'),
                        movieCard('7', null, 'No Poster'),
                    ]),
                    header('Favorite TV shows'),
                    carousel('favorite_tv_carousel', [
                        movieCard('tv_1399', 'https://image.tmdb.org/t/p/w500/show.jpg', 'A Show'),
                        movieCard('tv_66', null, 'Posterless Show'),
                    ]),
                ],
            },
        };
        expect(JSON.stringify(body)).toBe(JSON.stringify(expected));
    });

    it('gives TV cards a tv_ id and the action that opens the TV detail screen', async () => {
        const [, , , , tv] = await children();

        expect(tv.items.map((item: any) => [item.movie_id, item.action])).toEqual(
            ['tv_1399', 'tv_66'].map((id) => [
                id,
                { type: 'navigation_action', destination: 'movie_detail_screen', params: { movie_id: id } },
            ]),
        );
    });

    it('never sends the email', async () => {
        fakeTmdb.respond(routes());

        const { body } = await get();

        expect(JSON.stringify(body)).not.toMatch(/email|never-forwarded|Not forwarded/);
    });

    it('shows every result of the first page', async () => {
        const results = Array.from({ length: 20 }, (_, index) => ({ id: index + 1, title: `Movie ${index}` }));

        const [, , carousel] = await children({ [MOVIES]: { results } });

        expect(carousel.items.map((item: { movie_id: string }) => item.movie_id)).toEqual(
            results.map(({ id }) => String(id)),
        );
    });

    it.each([
        ['a missing poster_path', undefined],
        ['a null poster_path', null],
        ['an empty poster_path', ''],
    ])('sends a null poster_url for %s', async (_label, poster_path) => {
        const [, , carousel] = await children({ [MOVIES]: { results: [{ id: 1, title: 'A', poster_path }] } });

        expect(carousel.items[0]).toHaveProperty('poster_url', null);
    });

    it('keeps title a string when TMDB sends none', async () => {
        const [, , movie, , tv] = await children({ [MOVIES]: { results: [{ id: 1 }] }, [TV]: { results: [{ id: 2 }] } });

        expect([movie.items[0].title.text_content, tv.items[0].title.text_content]).toEqual(['', '']);
    });

    const noMovies = { type: 'text', text_content: 'No favorite movies yet' };
    const noTv = { type: 'text', text_content: 'No favorite TV shows yet' };

    it('shows text instead of an empty movie carousel', async () => {
        const [, , movie, , tv] = await children({ [MOVIES]: empty });

        expect(movie).toStrictEqual(noMovies);
        expect(tv.type).toBe('movie_carousel');
    });

    it('shows text instead of an empty TV carousel', async () => {
        const [, , movie, , tv] = await children({ [TV]: empty });

        expect(movie.type).toBe('movie_carousel');
        expect(tv).toStrictEqual(noTv);
    });

    it('keeps both sections when there are no favorites', async () => {
        const result = await children({ [MOVIES]: empty, [TV]: empty });

        expect(result.map((child: { type: string }) => child.type)).toEqual([
            'profile_header',
            'section_header',
            'text',
            'section_header',
            'text',
        ]);
        expect([result[2], result[4]]).toStrictEqual([noMovies, noTv]);
    });

    const gravatar = 'https://secure.gravatar.com/avatar/fake-gravatar?s=256&d=404';

    it.each<[string, unknown, string | null]>([
        ['the TMDB path first', account.avatar, 'https://image.tmdb.org/t/p/w185/avatar.jpg'],
        ['Gravatar when the TMDB path is null', { gravatar: { hash: 'fake-gravatar' }, tmdb: { avatar_path: null } }, gravatar],
        ['Gravatar when the TMDB path is empty', { gravatar: { hash: 'fake-gravatar' }, tmdb: { avatar_path: '' } }, gravatar],
        ['Gravatar without a tmdb object', { gravatar: { hash: 'fake-gravatar' } }, gravatar],
        ['null for an empty hash', { gravatar: { hash: '' }, tmdb: { avatar_path: null } }, null],
        ['null for empty objects', { gravatar: {}, tmdb: {} }, null],
        ['null without an avatar', undefined, null],
    ])('uses %s for the avatar', async (_label, avatar, expected) => {
        const [profile] = await children({ [ACCOUNT]: { ...account, avatar } });

        expect(profile).toStrictEqual({ type: 'profile_header', avatar_url: expected, username: 'answerfan' });
    });
});

describe('account screen TMDB calls', () => {
    const list = (path: string) => ({
        method: 'GET',
        path,
        query: { session_id: SESSION, sort_by: 'created_at.desc', page: '1' },
    });

    it('reads the account, then both first pages', async () => {
        fakeTmdb.respond(routes());

        await get();

        expect(fakeTmdb.calls()).toStrictEqual([
            { method: 'GET', path: ACCOUNT, query: { session_id: SESSION } },
            list(MOVIES),
            list(TV),
        ]);
    });

    it('starts the lists only after the account, and both before either answers', async () => {
        fakeTmdb.respond(routes());
        const releaseAccount = fakeTmdb.hold(ACCOUNT);
        const releaseMovies = fakeTmdb.hold(MOVIES);
        const releaseTv = fakeTmdb.hold(TV);

        const response = get();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(fakeTmdb.requestedPaths()).toEqual([ACCOUNT]);

        releaseAccount();
        await vi.waitFor(() => expect(fakeTmdb.requestedPaths()).toEqual([ACCOUNT, MOVIES, TV]));

        releaseTv();
        releaseMovies();
        expect((await response).status).toBe(200);
    });

    it('answers HEAD like GET', async () => {
        fakeTmdb.respond(routes());

        const { status, headers } = await get(SIGNED_IN, 'HEAD');

        expect(status).toBe(200);
        expect(headers).toStrictEqual({ ...NEGOTIATED, 'cache-control': 'private, no-store' });
    });
});

describe('account screen errors', () => {
    const invalid = { 'x-session-invalid': 'true' };

    it.each<[string, Record<string, string>]>([
        ['no header', {}],
        ['an empty bearer', { authorization: 'Bearer ' }],
        ['another scheme', { authorization: `Basic ${SESSION}` }],
    ])('returns SIGN_IN_REQUIRED for %s without calling TMDB', async (_label, headers) => {
        expectError(await get(headers), 'SIGN_IN_REQUIRED');
        expect(fakeTmdb.calls()).toEqual([]);
    });

    it.each([
        ['with spaces', 'two words'],
        ['with a query injection', 'abc&account_id=1'],
        ['over 256 characters', 'a'.repeat(257)],
    ])('flags a session %s as invalid without calling TMDB', async (_label, session) => {
        expectError(await get({ authorization: `Bearer ${session}` }), 'SESSION_EXPIRED', invalid);
        expect(fakeTmdb.calls()).toEqual([]);
    });

    describe.each([
        ['the account', ACCOUNT, 1],
        ['the favorite movies', MOVIES, 3],
        ['the favorite TV shows', TV, 3],
    ])('on %s', (_label, path, callCount) => {
        it.each([
            [401, 3],
            [401, 14],
            [401, 17],
            [404, 37],
            [401, 31],
            [401, 32],
            [403, 45],
        ])('flags a session TMDB rejects with %i, status_code %i', async (status, statusCode) => {
            fakeTmdb.respond(routes({ [path]: tmdbError(status, statusCode) }));

            expectError(await get(), 'SESSION_EXPIRED', invalid);
            expect(fakeTmdb.calls()).toHaveLength(callCount);
        });

        it.each<[string, unknown, ErrorCode, Record<string, string>]>([
            ['an invalid API key', tmdbError(401, 7), 'SERVICE_MISCONFIGURED', {}],
            ['an unexplained 403', tmdbError(403), 'SERVICE_MISCONFIGURED', {}],
            ['a 404', tmdbError(404, 34), 'UPSTREAM_ERROR', {}],
            ['a server error', tmdbError(500, 11), 'UPSTREAM_ERROR', {}],
            ['rate limiting', tmdbError(429, 25), 'RATE_LIMITED', { 'retry-after': '10' }],
            ['an unusable body', {}, 'UPSTREAM_ERROR', {}],
            ['an empty body', null, 'UPSTREAM_ERROR', {}],
        ])('maps %s without flagging the session', async (_case, route, code, extra) => {
            fakeTmdb.respond(routes({ [path]: route }));

            expectError(await get(), code, extra);
        });
    });

    it.each<[string, Record<string, unknown>]>([
        ['an account without a username', { [ACCOUNT]: { id: 548 } }],
        ['results that are not an array', { [MOVIES]: { results: 'x' } }],
        ['a movie without an id', { [MOVIES]: { results: [{ title: 'A' }] } }],
        ['a TV show without an id', { [TV]: { results: [{ name: 'A' }] } }],
        ['a null TV result', { [TV]: { results: [null] } }],
    ])('returns UPSTREAM_ERROR for %s', async (_label, overrides) => {
        fakeTmdb.respond(routes(overrides));

        expectError(await get(), 'UPSTREAM_ERROR');
    });

    it('returns UPSTREAM_TIMEOUT when TMDB is slow', async () => {
        fakeTmdb.failCode('ECONNABORTED');

        expectError(await get(), 'UPSTREAM_TIMEOUT');
    });

    it('returns SERVICE_MISCONFIGURED without the TMDB key', async () => {
        vi.stubEnv('TMDB_API_KEY', '');

        expectError(await get(), 'SERVICE_MISCONFIGURED');
        expect(fakeTmdb.calls()).toEqual([]);
    });

    it('is closed during maintenance', async () => {
        vi.stubEnv('MAINTENANCE_MODE', 'true');

        expectError(await get(), 'MAINTENANCE', { 'retry-after': '300' }, {});
        expect(fakeTmdb.calls()).toEqual([]);
    });

    it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('rejects %s', async (method) => {
        expectError(await get(SIGNED_IN, method), 'METHOD_NOT_ALLOWED', { allow: 'GET, HEAD' }, {});
        expect(fakeTmdb.calls()).toEqual([]);
    });

    it('leaves other endpoints without the header', async () => {
        fakeTmdb.respond({ [ACCOUNT]: tmdbError(401, 3) });

        const response = await invoke(favoriteHandler, {}, '/', {
            method: 'POST',
            headers: SIGNED_IN,
            body: { movie_id: '42', favorite: true },
        });

        expectError(response, 'SESSION_EXPIRED', {}, {});
    });
});

describe('account screen logs', () => {
    let lines: string[] = [];

    beforeEach(() => {
        lines = [];
        for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
            vi.spyOn(console, level).mockImplementation((...args) => void lines.push(args.map(String).join(' ')));
        }
    });

    function expectNoPersonalData() {
        const log = lines.join('\n');
        expect(lines.length).toBeGreaterThan(0);
        expect(log).not.toContain(SESSION);
        expect(log).not.toMatch(/answerfan|fake-gravatar|never-forwarded|The Answer|A Show/);
    }

    it('hold no session or profile data on success', async () => {
        fakeTmdb.respond(routes());

        await get();

        expect(lines.join('\n')).toContain('session_id=***');
        expectNoPersonalData();
    });

    it.each([ACCOUNT, MOVIES, TV])('hold no session when %s fails and echoes it', async (path) => {
        const echo = { session_id: SESSION, note: `Bearer ${SESSION} ?session_id=${SESSION}` };
        fakeTmdb.respond(routes({ [path]: tmdbError(401, 3, echo) }));

        await get();

        expectNoPersonalData();
    });
});

describe('vercel.json', () => {
    it('rewrites /account_screen before the catch-all', () => {
        const sources = vercelConfig.rewrites.map(({ source }) => source);

        expect(vercelConfig.rewrites).toContainEqual({ source: '/account_screen', destination: '/api/account_screen' });
        expect(sources.indexOf('/account_screen')).toBeLessThan(sources.indexOf('/(.*)'));
        expect(sources.at(-1)).toBe('/(.*)');
    });
});
