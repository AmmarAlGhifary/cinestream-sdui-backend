import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/favorite';
import { getFavoriteState } from '../src/data/tmdb/accountRepository';
import { AppError, ERROR_CATALOG, type ErrorCode } from '../src/errors/appError';
import { account, SESSION, SIGNED_IN } from './helpers/account';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';

vi.mock('axios', () => import('./helpers/axiosMock'));

const FAVORITE_PATH = '/account/548/favorite';
const routes = { '/account': account, [FAVORITE_PATH]: { success: true, status_code: 1 } };

const post = (body: unknown, headers: Record<string, string> = SIGNED_IN) =>
    invoke(handler, {}, '/', { method: 'POST', body, headers });

function expectError(response: Awaited<ReturnType<typeof invoke>>, code: ErrorCode) {
    expect(response.status).toBe(ERROR_CATALOG[code].status);
    expect(response.body).toStrictEqual(errorBody(code));
    expect(response.headers['cache-control']).toBe('no-store');
}

beforeEach(() => fakeTmdb.reset());

describe('POST /api/favorite for a TV show', () => {
    it.each([
        [true, 'favorite'],
        [false, 'favorite_border'],
    ])('sets favorite to %s and returns the %s button', async (favorite, icon) => {
        fakeTmdb.respond(routes);

        const { status, body, headers } = await post({ movie_id: 'tv_1399', favorite });

        expect(status).toBe(200);
        expect(body).toStrictEqual({
            movie_id: 'tv_1399',
            is_favorite: favorite,
            icon_button: {
                type: 'icon_button',
                icon_name: icon,
                action: {
                    type: 'api_action',
                    endpoint: '/api/favorite',
                    method: 'POST',
                    body: { movie_id: 'tv_1399', favorite: !favorite },
                },
            },
        });
        expect(headers).toStrictEqual({
            vary: 'X-SDUI-Schema, X-Blueprint-Version',
            'x-sdui-schema': '1',
            'cache-control': 'private, no-store',
        });
        expect(fakeTmdb.calls()).toStrictEqual([
            { method: 'GET', path: '/account', query: { session_id: SESSION } },
            {
                method: 'POST',
                path: FAVORITE_PATH,
                query: { session_id: SESSION },
                body: { media_type: 'tv', media_id: 1399, favorite },
            },
        ]);
    });

    it.each(['tv_1', 'tv_1399', 'tv_2147483648', 'tv_9999999999'])(
        'repeats %s exactly, as a string, at both places the client looks',
        async (sent) => {
            fakeTmdb.respond(routes);

            const { body } = await post({ movie_id: sent, favorite: true });

            expect(body.movie_id).toBe(sent);
            expect(body.icon_button.action.body.movie_id).toBe(sent);
            expect(JSON.stringify(body)).toContain(`"movie_id":"${sent}"`);
            expect(JSON.stringify(body)).not.toMatch(/"movie_id":\d/);
        },
    );

    it('keeps the movie request and response as they were', async () => {
        fakeTmdb.respond(routes);

        const { body } = await post({ movie_id: '1399', favorite: true });

        expect(body.movie_id).toBe('1399');
        expect(body.icon_button.action.body).toStrictEqual({ movie_id: '1399', favorite: false });
        expect(fakeTmdb.calls()[1].body).toStrictEqual({ media_type: 'movie', media_id: 1399, favorite: true });
    });

    it.each<[string, unknown, ErrorCode]>([
        ['the prefix alone', 'tv_', 'INVALID_PARAMETER'],
        ['an upper-case prefix', 'TV_1399', 'INVALID_PARAMETER'],
        ['a mixed-case prefix', 'Tv_1399', 'INVALID_PARAMETER'],
        ['another prefix', 'tmdb_1399', 'INVALID_PARAMETER'],
        ['a doubled prefix', 'tv_tv_1399', 'INVALID_PARAMETER'],
        ['a leading zero', 'tv_01399', 'INVALID_PARAMETER'],
        ['zero', 'tv_0', 'INVALID_PARAMETER'],
        ['eleven digits', 'tv_12345678901', 'INVALID_PARAMETER'],
        ['text', 'tv_abc', 'INVALID_PARAMETER'],
        ['a leading space', ' tv_1399', 'INVALID_PARAMETER'],
        ['a trailing newline', 'tv_1399\n', 'INVALID_PARAMETER'],
        ['a path', 'tv_1399/../1', 'INVALID_PARAMETER'],
        ['a query injection', 'tv_1399&account_id=1', 'INVALID_PARAMETER'],
        ['a number', 1399, 'INVALID_PARAMETER'],
        ['an array', ['tv_1399'], 'INVALID_PARAMETER'],
        ['an empty string', '', 'MISSING_PARAMETER'],
        ['null', null, 'MISSING_PARAMETER'],
    ])('rejects %s without calling TMDB', async (_label, movieId, code) => {
        expectError(await post({ movie_id: movieId, favorite: true }), code);
        expect(fakeTmdb.calls()).toEqual([]);
    });

    it.each<[string, string, number, number | undefined, ErrorCode]>([
        ['an unknown show', FAVORITE_PATH, 404, 34, 'TV_NOT_FOUND'],
        ['a 404 without a status_code', FAVORITE_PATH, 404, undefined, 'TV_NOT_FOUND'],
        ['a session rejected on the write', FAVORITE_PATH, 401, 3, 'SESSION_EXPIRED'],
        ['a session not found on the write', FAVORITE_PATH, 404, 37, 'SESSION_EXPIRED'],
        ['a suspension on the write', FAVORITE_PATH, 403, 45, 'SESSION_EXPIRED'],
        ['an invalid API key on the write', FAVORITE_PATH, 401, 7, 'SERVICE_MISCONFIGURED'],
        ['rate limiting', FAVORITE_PATH, 429, 25, 'RATE_LIMITED'],
        ['a server error', FAVORITE_PATH, 500, 11, 'UPSTREAM_ERROR'],
        ['a rejected session on the account', '/account', 401, 3, 'SESSION_EXPIRED'],
        ['a 404 on the account', '/account', 404, 34, 'UPSTREAM_ERROR'],
    ])('maps %s', async (_label, path, status, statusCode, code) => {
        fakeTmdb.respond({ ...routes, [path]: tmdbError(status, statusCode) });

        expectError(await post({ movie_id: 'tv_1399', favorite: true }), code);
    });

    it('still maps an unknown movie to MOVIE_NOT_FOUND', async () => {
        fakeTmdb.respond({ ...routes, [FAVORITE_PATH]: tmdbError(404, 34) });

        expectError(await post({ movie_id: '1399', favorite: true }), 'MOVIE_NOT_FOUND');
    });

    it('never sends or logs the session id outside the query TMDB expects', async () => {
        const lines: string[] = [];
        for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
            vi.spyOn(console, level).mockImplementation((line) => lines.push(String(line)));
        }
        fakeTmdb.respond({ ...routes, [FAVORITE_PATH]: tmdbError(404, 34) });

        const failed = await post({ movie_id: 'tv_1399', favorite: true });
        fakeTmdb.respond(routes);
        const succeeded = await post({ movie_id: 'tv_1399', favorite: true });

        expect(lines.length).toBeGreaterThan(0);
        expect(lines.join('\n')).not.toContain(SESSION);
        expect(JSON.stringify([failed.body, succeeded.body])).not.toContain(SESSION);
        expect(fakeTmdb.calls().every((call) => call.body === undefined || !JSON.stringify(call.body).includes(SESSION))).toBe(true);
    });
});

describe('getFavoriteState', () => {
    const state = (kind: 'movie' | 'tv', id: string) => getFavoriteState({ kind, id }, SESSION);
    const failure = async (promise: Promise<unknown>) => promise.then(() => undefined, (error: unknown) => error);

    it.each<[string, 'movie' | 'tv', string, string]>([
        ['a TV show', 'tv', '1399', '/tv/1399/account_states'],
        ['a movie', 'movie', '42', '/movie/42/account_states'],
    ])('asks TMDB about %s with the session in the query', async (_label, kind, id, path) => {
        fakeTmdb.respond({ [path]: { id: Number(id), favorite: true } });

        await expect(state(kind, id)).resolves.toBe(true);

        expect(fakeTmdb.calls()).toStrictEqual([{ method: 'GET', path, query: { session_id: SESSION } }]);
    });

    it('reports a show that is not a favorite', async () => {
        fakeTmdb.respond({ '/tv/1399/account_states': { id: 1399, favorite: false } });

        await expect(state('tv', '1399')).resolves.toBe(false);
    });

    it.each<[string, number, number | undefined, ErrorCode]>([
        ['an unknown show', 404, 34, 'TV_NOT_FOUND'],
        ['a rejected session', 401, 3, 'SESSION_EXPIRED'],
        ['a denied session', 401, 17, 'SESSION_EXPIRED'],
        ['a session not found', 404, 37, 'SESSION_EXPIRED'],
        ['a suspended account', 403, 45, 'SESSION_EXPIRED'],
    ])('maps %s on a show', async (_label, status, statusCode, code) => {
        fakeTmdb.respond({ '/tv/1399/account_states': tmdbError(status, statusCode) });

        const error = await failure(state('tv', '1399'));

        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe(code);
    });

    it.each<[string, number, number | undefined, ErrorCode]>([
        ['an unknown movie', 404, 34, 'MOVIE_NOT_FOUND'],
        ['a rejected session', 401, 3, 'SESSION_EXPIRED'],
        ['a session not found', 404, 37, 'SESSION_EXPIRED'],
    ])('still maps %s on a movie', async (_label, status, statusCode, code) => {
        fakeTmdb.respond({ '/movie/42/account_states': tmdbError(status, statusCode) });

        const error = await failure(state('movie', '42'));

        expect((error as AppError).code).toBe(code);
    });

    it('leaves a rejected API key and other failures to the usual mapping', async () => {
        fakeTmdb.respond({ '/tv/1399/account_states': tmdbError(401, 7) });

        const error = (await failure(state('tv', '1399'))) as { response?: { status: number } };

        expect(error).not.toBeInstanceOf(AppError);
        expect(error.response?.status).toBe(401);
    });

    it.each(['two words', 'abc&account_id=1', 'a'.repeat(257)])(
        'rejects the session %j without calling TMDB',
        async (session) => {
            const error = await failure(getFavoriteState({ kind: 'tv', id: '1399' }, session));

            expect((error as AppError).code).toBe('SESSION_EXPIRED');
            expect(fakeTmdb.calls()).toEqual([]);
        },
    );

    it('rejects an account-states body without a favorite flag', async () => {
        fakeTmdb.respond({ '/tv/1399/account_states': { id: 1399 } });

        expect(((await failure(state('tv', '1399'))) as AppError).code).toBe('UPSTREAM_ERROR');
    });
});
