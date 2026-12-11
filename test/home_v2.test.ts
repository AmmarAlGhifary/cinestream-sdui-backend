import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/home';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { nodeIds } from './helpers/blueprintNodes';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';
import { movie, onTheAir, trending, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0' };
const VARY = 'X-SDUI-Schema, X-Blueprint-Version';
const HERO_AND_MOVIE_ROWS = ['hero', 'trending_header', 'trending_carousel', 'upcoming_header', 'upcoming_carousel'];

const respond = (overrides: Record<string, unknown> = {}) =>
    fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': onTheAir, ...overrides });

const get = (headers: Record<string, string> = BLUEPRINT) => invoke(handler, {}, '/', { headers });

const rowIds = (body: any) => body.body.children.map((node: any) => node.id);

const cards = (carousel: any) => carousel.children.map((card: any) => {
    const [poster, title] = card.children[0].children;
    return [title.text, poster.url, card.action.destination, card.action.params];
});

beforeEach(() => fakeTmdb.reset());

describe('GET /api/home as Blueprint v2', () => {
    it('returns the home screen', async () => {
        respond();

        const { status, body, headers } = await get();

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expectValidBlueprint(body);
        const all = nodeIds(body);
        expect(new Set(all).size).toBe(all.length);
        expect(headers).toStrictEqual({ vary: VARY, 'x-sdui-schema': '2' });
        expect(rowIds(body)).toEqual([...HERO_AND_MOVIE_ROWS, 'tv_header', 'tv_carousel']);
    });

    it('shows the hero, then a header and a carousel for each list', async () => {
        respond();

        const { body } = await get();
        const [hero, trendingHeader, trendingRow, upcomingHeader, upcomingRow, tvHeader, tvRow] = body.body.children;
        const [picture, texts] = hero.children;
        const [title, , description, buttons] = texts.children;

        expect(picture.modifier.height).toEqual({ type: 'exact', value: 250 });
        expect(description).toMatchObject({ style: 'body', modifier: { text_color: '@on_background' } });
        expect(description).not.toHaveProperty('max_lines');
        expect(buttons.modifier).toEqual({ padding: { top: 16 } });
        expect(JSON.stringify(body)).not.toContain('"gradient"');
        expect([picture.url, title.text, description.text]).toEqual(
            ['https://image.tmdb.org/t/p/w780/backdrop-100.jpg', 'Movie 100', 'Overview of movie 100.'],
        );
        expect(buttons.children.map((node: any) => [node.text, node.action.destination, node.action.params])).toEqual(
            [['View Details', 'movie_detail_screen', { movie_id: '100' }]],
        );

        const headers = [trendingHeader, upcomingHeader, tvHeader].map(({ children: [heading, seeAll] }: any) =>
            [heading.text, seeAll?.action.params]);
        expect(headers).toEqual([
            ['This Week!', { list_type: 'trending' }],
            ['Coming Soon', { list_type: 'upcoming' }],
            ['Latest TV Shows', undefined],
        ]);

        // The hero is not repeated in its row, and each row keeps ten.
        expect(cards(trendingRow).map((card: any) => card[3].movie_id)).toEqual(
            Array.from({ length: 10 }, (_, i) => String(101 + i)),
        );
        expect(cards(upcomingRow).map((card: any) => card[3].movie_id)).toEqual(
            Array.from({ length: 10 }, (_, i) => String(200 + i)),
        );
        expect(cards(trendingRow)[0][0]).toBe('Named Only');
        expect(cards(trendingRow)[1][1]).toBeNull();
        expect(cards(tvRow)[0]).toEqual(
            ['Show 500', 'https://image.tmdb.org/t/p/w500/tv-poster-500.jpg', 'movie_detail_screen', { movie_id: 'tv_500' }],
        );
        expect([trendingRow, upcomingRow, tvRow].map((row: any) => row.orientation)).toEqual(
            ['horizontal', 'horizontal', 'horizontal'],
        );
    });

    it('has a top bar with the title and search, no back button', async () => {
        respond();

        const { top_bar } = (await get()).body;

        expect(top_bar.title.text).toBe('CineStream');
        expect(top_bar).not.toHaveProperty('navigation_icon');
        expect(top_bar.actions).toEqual([{
            type: 'icon_button',
            id: 'home_search',
            icon: 'search',
            content_description: 'Search',
            action: { type: 'navigate', destination: 'search_screen' },
        }]);
    });

    it('keeps ids unique when a movie is in several rows, or twice in one', async () => {
        respond({
            '/trending/movie/week': { results: [movie(1), movie(2), movie(2)] },
            '/movie/upcoming': { results: [movie(1), movie(2)] },
        });

        const { body } = await get();
        const all = nodeIds(body);

        expect(new Set(all).size).toBe(all.length);
        expect(body.body.children[2].children.map((card: any) => card.id)).toEqual(['trending_2', 'trending_2_2']);
        expectValidBlueprint(body);
    });

    it.each<[string, unknown]>([
        ['the request fails', tmdbError(500, 11)],
        ['the response is unusable', {}],
        ['no show has a poster', { results: [] }],
    ])('drops only the TV row when %s', async (_label, tv) => {
        respond({ '/tv/on_the_air': tv });

        const { status, body } = await get();

        expect(status).toBe(200);
        expect(rowIds(body)).toEqual(HERO_AND_MOVIE_ROWS);
        expectValidBlueprint(body);
    });

    it('matches the snapshot without the TV row', async () => {
        respond({ '/tv/on_the_air': tmdbError(500, 11) });

        expect((await get()).body).toMatchSnapshot();
    });

    it('shows a fallback for a hero without a backdrop', async () => {
        respond({ '/trending/movie/week': { results: [movie(1, { backdrop_path: null }), movie(2)] } });

        const { body } = await get();
        const picture = body.body.children[0].children[0];

        expect(picture.url).toBeNull();
        expectValidBlueprint(body);
    });
});

describe('GET /api/home errors as Blueprint v2', () => {
    it('answers with the error body when a required list fails', async () => {
        respond({ '/movie/upcoming': tmdbError(500, 11) });

        const { status, body, headers } = await get();

        expect(status).toBe(502);
        expect(body).toStrictEqual(errorBody('UPSTREAM_ERROR'));
        expect(headers.vary).toBe(VARY);
    });
});
