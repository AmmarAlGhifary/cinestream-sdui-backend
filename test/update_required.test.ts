import { beforeEach, describe, expect, it, vi } from 'vitest';
import account from '../api/account_screen';
import detail from '../api/movie_detail_screen';
import home from '../api/home';
import list from '../api/movie_list_screen';
import search from '../api/search';
import { SIGNED_IN } from './helpers/account';
import { fakeTmdb } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke, type Handler } from './helpers/http';

vi.mock('axios', () => import('./helpers/axiosMock'));

const UPDATE_REQUIRED = {
    type: 'screen',
    screen_id: 'update_required',
    toolbar: {
        type: 'app_bar',
        title: { type: 'toolbar_title', text_content: 'CineStream', alignment: 'start', style: 'headline' },
        actions: [],
    },
    body: {
        type: 'column',
        children: [
            { type: 'toolbar_title', text_content: 'Update required', alignment: 'center', style: 'headline' },
            { type: 'text', text_content: 'This version of CineStream is no longer supported. Update the app to keep watching.' },
        ],
    },
};

const ROUTES: [string, Handler, Record<string, string>][] = [
    ['home', home, {}],
    ['movie_detail_screen', detail, { movie_id: '42' }],
    ['movie_list_screen', list, { list_type: 'trending' }],
    ['search', search, { query: 'answer' }],
    ['account_screen', account, {}],
];

const CLIENTS: [string, Record<string, string>][] = [
    ['no headers', {}],
    ['schema 1', { 'X-SDUI-Schema': '1' }],
    ['schema 1 with Blueprint 0.7.0', { 'X-SDUI-Schema': '1', 'X-Blueprint-Version': '0.7.0' }],
    ['schema 2 without a Blueprint version', { 'X-SDUI-Schema': '2' }],
    ['schema 2 with Blueprint 0.6.0', { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.6.0' }],
    ['schema 2 with Blueprint 0.6.9', { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.6.9' }],
    ['schema 2 with a 0.7.0 prerelease', { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0-rc.1' }],
    ['schema 2 with a garbage version', { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': 'abc' }],
    ['a garbage schema', { 'X-SDUI-Schema': 'abc', 'X-Blueprint-Version': '0.7.0' }],
    ['only a Blueprint version', { 'X-Blueprint-Version': '0.7.0' }],
];

const NEGOTIATED = { vary: 'X-SDUI-Schema, X-Blueprint-Version', 'x-sdui-schema': '1' };

beforeEach(() => fakeTmdb.reset());

describe.each(ROUTES)('/api/%s for an app that cannot draw v2', (_route, handler, query) => {
    it.each(CLIENTS)('answers 200 with the update screen for %s', async (_label, headers) => {
        const response = await invoke(handler, query, '/', { headers });

        expect(response.status).toBe(200);
        expect(response.body).toStrictEqual(UPDATE_REQUIRED);
        expect(response.headers).toStrictEqual(NEGOTIATED);
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it('needs no parameters, sign-in or TMDB key', async () => {
        vi.stubEnv('TMDB_API_KEY', '');

        const response = await invoke(handler);

        expect(response.status).toBe(200);
        expect(response.body).toStrictEqual(UPDATE_REQUIRED);
    });

    it('ignores a session, even a malformed one', async () => {
        for (const headers of [SIGNED_IN, { authorization: 'Bearer two words' }]) {
            const response = await invoke(handler, query, '/', { headers });

            expect(response.body).toStrictEqual(UPDATE_REQUIRED);
            expect(response.headers).toStrictEqual(NEGOTIATED);
        }
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it('is still closed during maintenance', async () => {
        vi.stubEnv('MAINTENANCE_MODE', 'true');

        const response = await invoke(handler, query);

        expect(response.status).toBe(503);
        expect(response.body).toStrictEqual(errorBody('MAINTENANCE'));
    });
});

describe('parameters that v2 rejects', () => {
    it.each<[string, Handler, Record<string, string>]>([
        ['a malformed movie_id', detail, { movie_id: 'abc' }],
        ['an unknown list_type', list, { list_type: 'popular' }],
        ['a similar list without movie_id', list, { list_type: 'similar' }],
        ['an over-long query', search, { query: 'a'.repeat(201) }],
    ])('do not stop the update screen: %s', async (_label, handler, query) => {
        const response = await invoke(handler, query);

        expect(response.status).toBe(200);
        expect(response.body).toStrictEqual(UPDATE_REQUIRED);
    });
});
