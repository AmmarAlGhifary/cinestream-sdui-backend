import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/search';
import { fakeTmdb } from './helpers/axiosMock';
import { nodeIds } from './helpers/blueprintNodes';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { invoke } from './helpers/http';
import { movie, searchResults } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const V2 = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0' };

const typesOf = (node: unknown, found = new Set<string>()): Set<string> => {
    if (Array.isArray(node)) node.forEach((child) => typesOf(child, found));
    else if (node && typeof node === 'object') {
        const { type } = node as { type?: unknown };
        if (typeof type === 'string') found.add(type);
        Object.values(node).forEach((child) => typesOf(child, found));
    }
    return found;
};

describe('GET /api/search as Blueprint v2', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns the search results screen at Blueprint 0.7.0', async () => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const { status, body, headers } = await invoke(handler, { query: 'answer' }, '/', { headers: V2 });

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expectValidBlueprint(body);
        expect(headers['x-sdui-schema']).toBe('2');
        expect(headers.vary).toBe('X-SDUI-Schema, X-Blueprint-Version');
    });

    it('returns the empty search screen without calling TMDB', async () => {
        const { body } = await invoke(handler, {}, '/', { headers: V2 });

        expect(body).toMatchSnapshot();
        expectValidBlueprint(body);
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it('is a version 2 payload without schema_version or a top bar', async () => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const { body } = await invoke(handler, { query: 'answer' }, '/', { headers: V2 });

        expect(body.version).toBe(2);
        expect(body).not.toHaveProperty('schema_version');
        expect(body).not.toHaveProperty('top_bar');
    });

    it('keeps the items, order and destinations of v1, with string movie ids', async () => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const v1 = (await invoke(handler, { query: 'answer' })).body;
        const v2 = (await invoke(handler, { query: 'answer' }, '/', { headers: V2 })).body;

        const v1Items = v1.body.items.map((item: any) => [item.movie_id, item.action.destination, item.action.params]);
        const v2Items = v2.body.children.map((item: any) => [item.action.params.movie_id, item.action.destination, item.action.params]);
        expect(v2Items).toEqual(v1Items);
        expect(v2Items.map(([id]: string[]) => id)).toEqual(['400', '401', '402']);
    });

    it('shows initials in place of a missing poster, and a poster url otherwise', async () => {
        fakeTmdb.respond({ '/search/movie': { results: [movie(1), movie(2, { poster_path: null, title: 'the answer' })] } });

        const { body } = await invoke(handler, { query: 'x' }, '/', { headers: V2 });
        const [withPoster, without] = body.body.children.map((item: any) => item.children[0].children[0]);

        expect(withPoster.url).toContain('/w500/poster-1.jpg');
        expect(withPoster).not.toHaveProperty('fallback');
        expect(without.url).toBeNull();
        expect(without.fallback).toEqual({ text: 'TA', color: '@surface_container_high' });
    });

    it('keeps a movie TMDB returns twice, in order, with unique ids', async () => {
        fakeTmdb.respond({ '/search/movie': { results: [movie(7), movie(8), movie(7), movie(7)] } });

        const v1 = (await invoke(handler, { query: 'x' })).body;
        const { body } = await invoke(handler, { query: 'x' }, '/', { headers: V2 });
        const all = nodeIds(body);

        expect(body.body.children.map((item: any) => item.action.params.movie_id))
            .toEqual(v1.body.items.map((item: any) => item.movie_id));
        expect(body.body.children.map((item: any) => item.id))
            .toEqual(['search_item_7', 'search_item_8', 'search_item_7_2', 'search_item_7_3']);
        expect(new Set(all).size).toBe(all.length);
        expectValidBlueprint(body);
    });

    it('gives every node a unique id and uses no hex colours', async () => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const { body } = await invoke(handler, { query: 'answer' }, '/', { headers: V2 });
        const all = nodeIds(body);

        expect(new Set(all).size).toBe(all.length);
        // 'exact' is a size's type.
        expect(typesOf(body)).toEqual(new Set(['text', 'navigate', 'list', 'card', 'row', 'image', 'column', 'spacer', 'exact']));
        expect(JSON.stringify(body)).not.toMatch(/"#[0-9A-Fa-f]{3,8}"/);
    });
});

describe('which format GET /api/search serves', () => {
    beforeEach(() => fakeTmdb.reset());

    it.each<[string, Record<string, string>]>([
        ['no headers', {}],
        ['schema 2 without a Blueprint version', { 'X-SDUI-Schema': '2' }],
        ['schema 2 with Blueprint 0.6.0', { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.6.0' }],
        ['schema 2 with a garbage version', { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': 'abc' }],
        ['schema 1 with Blueprint 0.7.0', { 'X-SDUI-Schema': '1', 'X-Blueprint-Version': '0.7.0' }],
        ['a garbage schema', { 'X-SDUI-Schema': 'abc', 'X-Blueprint-Version': '0.7.0' }],
        ['only a Blueprint version', { 'X-Blueprint-Version': '0.7.0' }],
    ])('serves v1, byte for byte, for %s', async (_label, requestHeaders) => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const plain = await invoke(handler, { query: 'answer' });
        const asked = await invoke(handler, { query: 'answer' }, '/', { headers: requestHeaders });

        expect(JSON.stringify(asked.body)).toBe(JSON.stringify(plain.body));
        expect(asked.body.type).toBe('screen');
        expect(asked.headers['x-sdui-schema']).toBe('1');
        expect(asked.headers.vary).toBe('X-SDUI-Schema, X-Blueprint-Version');
    });

    it.each(['0.7.0', '0.10.0', '1.0.0'])('serves v2 for schema 2 with Blueprint %s', async (version) => {
        fakeTmdb.respond({ '/search/movie': searchResults });

        const { body, headers } = await invoke(handler, { query: 'answer' }, '/', {
            headers: { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': version },
        });

        expect(body.version).toBe(2);
        expect(headers['x-sdui-schema']).toBe('2');
    });

    it('serves v2 for a schema above 2', async () => {
        const { body } = await invoke(handler, {}, '/', { headers: { 'X-SDUI-Schema': '3', 'X-Blueprint-Version': '0.7.0' } });

        expect(body.version).toBe(2);
    });
});
