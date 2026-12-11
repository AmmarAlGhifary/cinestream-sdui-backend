import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/search';
import { fakeTmdb } from './helpers/axiosMock';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { errorBody } from './helpers/errors';
import { invokeV2 as invoke } from './helpers/http';
import { searchResults } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

describe('GET /api/search', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns the search results screen', async () => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const { status, body } = await invoke(handler, { query: 'answer' });

        expect(status).toBe(200);
        expectValidBlueprint(body);
        expect(fakeTmdb.requestedPaths()).toEqual(['/search/movie']);
    });

    it('returns an empty list when nothing matches', async () => {
        fakeTmdb.respond({ '/search/movie': { results: [] } });

        const { status, body } = await invoke(handler, { query: 'nothing' });

        expect(status).toBe(200);
        expect(body.body).toMatchObject({ type: 'list', id: 'search_results', children: [] });
    });

    it('returns the empty screen without calling TMDB when query is empty', async () => {
        const { status, body } = await invoke(handler, { query: '' });

        expect(status).toBe(200);
        expect(body.body).toMatchObject({ type: 'column', id: 'search_empty', children: [] });
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it('returns UPSTREAM_ERROR when the TMDB request fails', async () => {
        fakeTmdb.fail();

        const { status, body } = await invoke(handler, { query: 'answer' });

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });
});
