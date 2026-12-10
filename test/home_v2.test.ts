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
const OLD_BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.6.0' };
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

    it('has the rows, cards and actions of v1, in order', async () => {
        respond();

        const v1 = (await get({})).body;
        const v2 = (await get()).body;

        const [v1Hero, ...v1Rows] = v1.body.children;
        const [v2Hero, ...v2Rows] = v2.body.children;

        const [picture, texts] = v2Hero.children;
        const [title, , description, buttons] = texts.children;
        expect(picture.modifier.height).toEqual({ type: 'exact', value: 250 });
        expect(description).toMatchObject({ style: 'body', modifier: { text_color: '@on_background' } });
        expect(description).not.toHaveProperty('max_lines');
        expect(buttons.modifier).toEqual({ padding: { top: 16 } });
        expect(JSON.stringify(v2)).not.toContain('"gradient"');
        expect([picture.url, title.text, description.text]).toEqual(
            [v1Hero.image_url, v1Hero.title.title.text_content, v1Hero.description.text_content],
        );
        expect(buttons.children.map((node: any) => [node.text, node.action.destination, node.action.params])).toEqual(
            v1Hero.buttons.map((node: any) => [node.text, node.action.destination, node.action.params]),
        );

        expect(v2Rows).toHaveLength(v1Rows.length);
        v1Rows.forEach((v1Row: any, index: number) => {
            const v2Row = v2Rows[index];
            if (v1Row.type === 'section_header') {
                const [heading, seeAll] = v2Row.children;
                expect(heading.text).toBe(v1Row.title.text_content);
                expect(seeAll?.action.params).toEqual(v1Row.action_button?.action.params);
            } else {
                expect(v2Row.orientation).toBe('horizontal');
                expect(cards(v2Row)).toEqual(v1Row.items.map((item: any) =>
                    // v1 sends a broken ".../w500null" for a missing poster; v2 says there is none.
                    [item.title.text_content, item.poster_url.endsWith('null') ? null : item.poster_url, item.action.destination, item.action.params]));
            }
        });
    });

    it('has the v1 app bar: the title and search, no back button', async () => {
        respond();

        const v1 = (await get({})).body;
        const { top_bar } = (await get()).body;

        expect(top_bar.title.text).toBe(v1.toolbar.title.text_content);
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

describe('which format GET /api/home serves', () => {
    it('serves v1, byte for byte, with Blueprint 0.6.0', async () => {
        respond();

        const plain = await get({});
        const old = await get(OLD_BLUEPRINT);

        expect(JSON.stringify(old.body)).toBe(JSON.stringify(plain.body));
        expect(old.body.type).toBe('screen');
        for (const { headers } of [plain, old]) {
            expect(headers).toStrictEqual({ vary: VARY, 'x-sdui-schema': '1' });
        }
    });

    it('answers a v2 client with the v1 error when a required list fails', async () => {
        respond({ '/movie/upcoming': tmdbError(500, 11) });

        const { status, body, headers } = await get();

        expect(status).toBe(502);
        expect(body).toStrictEqual(errorBody('UPSTREAM_ERROR'));
        expect(headers.vary).toBe(VARY);
    });
});
