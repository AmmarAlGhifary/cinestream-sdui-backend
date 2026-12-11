import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/movie_list_screen';
import { nodeIds } from './helpers/blueprintNodes';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { invoke } from './helpers/http';
import { fakeTmdb } from './helpers/axiosMock';
import { movie, similar, similarTv, trending, tvShow, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const V2 = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0' };

const LISTS: [string, Record<string, string>, string, unknown, string][] = [
    ['trending', { list_type: 'trending' }, '/trending/movie/week', trending, 'Trending Movies'],
    ['upcoming', { list_type: 'upcoming' }, '/movie/upcoming', upcoming, 'Upcoming Movies'],
    ['similar movies', { list_type: 'similar', movie_id: '42' }, '/movie/42/similar', similar, 'Similar Movies'],
    ['similar shows', { list_type: 'similar', movie_id: 'tv_77' }, '/tv/77/similar', similarTv, 'Similar Shows'],
];

const get = (query: Record<string, string>, headers: Record<string, string> = V2) =>
    invoke(handler, query, '/', { headers });

describe('GET /api/movie_list_screen as Blueprint v2', () => {
    beforeEach(() => fakeTmdb.reset());

    it.each(LISTS)('returns the %s list', async (_label, query, path, tmdbBody, pageTitle) => {
        fakeTmdb.respond({ [path]: tmdbBody });

        const { status, body, headers } = await get(query);

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expectValidBlueprint(body);
        expect(body.version).toBe(2);
        expect(body).not.toHaveProperty('schema_version');
        expect(body.top_bar.title.text).toBe(pageTitle);
        expect(body.top_bar).not.toHaveProperty('navigation_icon');
        expect(body.top_bar).not.toHaveProperty('actions');
        const all = nodeIds(body);
        expect(new Set(all).size).toBe(all.length);
        expect(headers['x-sdui-schema']).toBe('2');
        expect(headers.vary).toBe('X-SDUI-Schema, X-Blueprint-Version');
        expect(fakeTmdb.requestedPaths()).toEqual([path]);
    });

    it.each(LISTS)('shows every title of the %s list, in order', async (_label, query, path, tmdbBody) => {
        fakeTmdb.respond({ [path]: tmdbBody });

        const { body } = await get(query);
        const titles = body.body.children.map((item: any) => item.children[0].children[1].children[0].text);
        const sent = (tmdbBody as { results: any[] }).results;

        expect(titles).toEqual(sent.filter((entry) => query.movie_id !== 'tv_77' || entry.poster_path).map((entry) => entry.title ?? entry.name));
    });

    it('shows initials for a movie without a poster', async () => {
        fakeTmdb.respond({ '/trending/movie/week': { results: [movie(1, { poster_path: null, title: 'the answer' })] } });

        const { body } = await get({ list_type: 'trending' });
        const [poster] = body.body.children[0].children[0].children;

        expect(poster.url).toBeNull();
        expect(poster.fallback).toEqual({ text: 'TA', color: '@surface_container_high' });
        expectValidBlueprint(body);
    });

    it.each<[string, Record<string, string>, string, unknown[], string[]]>([
        ['movie', { list_type: 'trending' }, '/trending/movie/week', [movie(7), movie(7)], ['list_item_7', 'list_item_7_2']],
        ['show', { list_type: 'similar', movie_id: 'tv_77' }, '/tv/77/similar', [tvShow(9), tvShow(9)], ['list_item_tv_9', 'list_item_tv_9_2']],
    ])('keeps a repeated %s with unique ids', async (_label, query, path, results, itemIds) => {
        fakeTmdb.respond({ [path]: { results } });

        const { body } = await get(query);
        const all = nodeIds(body);

        expect(body.body.children.map((item: any) => item.id)).toEqual(itemIds);
        expect(new Set(all).size).toBe(all.length);
        expectValidBlueprint(body);
    });

    it('returns an empty list when no similar show has a poster', async () => {
        fakeTmdb.respond({ '/tv/77/similar': { results: [tvShow(1, { poster_path: null })] } });

        const { status, body } = await get({ list_type: 'similar', movie_id: 'tv_77' });

        expect(status).toBe(200);
        expect(body.body.children).toEqual([]);
        expectValidBlueprint(body);
    });
});
