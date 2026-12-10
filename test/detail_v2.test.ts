import { beforeEach, describe, expect, it, vi } from 'vitest';
import favorite from '../api/favorite';
import detail from '../api/movie_detail_screen';
import { account, SESSION, SIGNED_IN } from './helpers/account';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { nodeIds } from './helpers/blueprintNodes';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';
import { movie, movieDetail, similar, similarTv, tvDetail, tvShow } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0' };
const OLD_BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.6.0' };
const VARY = 'X-SDUI-Schema, X-Blueprint-Version';

const CONTENT = [
    {
        id: '42',
        title: 'The Answer',
        routes: (favorited: boolean) => ({
            '/movie/42': movieDetail,
            '/movie/42/similar': similar,
            '/movie/42/account_states': { id: 42, favorite: favorited },
        }),
    },
    {
        id: 'tv_77',
        title: 'Night Shift',
        routes: (favorited: boolean) => ({
            '/tv/77': tvDetail,
            '/tv/77/similar': similarTv,
            '/tv/77/account_states': { id: 77, favorite: favorited },
        }),
    },
];

const toggleRoutes = { '/account': account, '/account/548/favorite': { success: true, status_code: 1 } };

const get = (id: string, headers: Record<string, string> = {}) =>
    invoke(detail, { movie_id: id }, '/', { headers });

const toggle = (movieId: string, next: boolean, headers: Record<string, string> = BLUEPRINT) =>
    invoke(favorite, {}, '/', { method: 'POST', body: { movie_id: movieId, favorite: next }, headers: { ...SIGNED_IN, ...headers } });

const heartOf = (body: any) => body.top_bar.actions[0];

/** A heart is checked against the schema as the content of a screen. */
const expectValidNode = (node: unknown) => expectValidBlueprint({ body: node });

beforeEach(() => fakeTmdb.reset());

describe.each(CONTENT)('GET /api/movie_detail_screen?movie_id=$id as Blueprint v2', ({ id, title, routes }) => {
    it.each<[string, Record<string, string>, boolean]>([
        ['signed out', {}, false],
        ['signed in, not a favorite', SIGNED_IN, false],
        ['signed in, a favorite', SIGNED_IN, true],
    ])('returns the screen %s', async (_label, auth, favorited) => {
        fakeTmdb.respond(routes(favorited));

        const { status, body, headers } = await get(id, { ...BLUEPRINT, ...auth });

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expectValidBlueprint(body);
        const all = nodeIds(body);
        expect(new Set(all).size).toBe(all.length);
        expect(headers).toMatchObject({ vary: VARY, 'x-sdui-schema': '2' });
        expect(heartOf(body)).toEqual({
            type: 'icon_button',
            id: `favorite_${id}`,
            icon: favorited ? 'favorite' : 'favorite_border',
            content_description: favorited ? 'Remove from favorites' : 'Add to favorites',
            action: { type: 'api_call', method: 'POST', endpoint: 'api/favorite', body: { movie_id: id, favorite: !favorited } },
        });
    });

    it('mirrors the v1 app bar: title, heart, the v1 share action and no back button', async () => {
        fakeTmdb.respond(routes(false));

        const v1 = (await get(id)).body;
        const { top_bar } = (await get(id, BLUEPRINT)).body;

        expect(top_bar.title.text).toBe(v1.toolbar.title.text_content);
        expect(top_bar).not.toHaveProperty('navigation_icon');
        expect(top_bar.actions.map((action: any) => action.icon)).toEqual(['favorite_border', 'share']);
        expect(top_bar.actions[1].action).toEqual(v1.toolbar.actions[1].action);
        expect(top_bar.actions[1].action.type).toBe('share_action');
    });

    it('shows the v1 hero, overview and similar cards, and nothing that plays', async () => {
        fakeTmdb.respond(routes(false));

        const v1 = (await get(id)).body;
        const { body } = await get(id, BLUEPRINT);
        const [hero, , overview, header, carousel] = body.body.children;
        const [v1Hero, , v1Overview, v1Header, v1Carousel] = v1.body.children;
        const [picture, texts] = hero.children;

        expect(hero.type).toBe('column');
        expect(picture).toMatchObject({
            type: 'image',
            url: v1Hero.image_url,
            scale: 'crop',
            placeholder_color: '@surface_variant',
            modifier: { width: { type: 'fill' }, height: { type: 'exact', value: 250 } },
        });
        expect(picture).not.toHaveProperty('aspect_ratio');
        expect(texts.modifier).toEqual({ padding: { all: 10 } });
        const [heading, gap, ...facts] = texts.children;
        expect(gap).toMatchObject({ type: 'spacer', size: 5 });
        for (const fact of facts) {
            expect(fact).toMatchObject({ style: 'body', modifier: { text_color: '@on_background' } });
            expect(fact).not.toHaveProperty('max_lines');
        }
        expect(JSON.stringify(body)).not.toContain('"gradient"');
        expect([heading, ...facts].map((node: any) => node.text)).toEqual(
            [v1Hero.title.title, v1Hero.description1, v1Hero.description2, v1Hero.description3].map((node) => node.text_content),
        );
        expect(heading.text).toBe(title);
        expect(overview.text).toBe(v1Overview.text_content);
        expect(header.children[0].text).toBe(v1Header.title.text_content);
        expect(header.children[1].action).toEqual({
            type: 'navigate',
            destination: 'movie_list_screen',
            params: { list_type: 'similar', movie_id: id },
        });
        expect(carousel.orientation).toBe('horizontal');
        expect(carousel.children.map((card: any) => {
            const [poster, name] = card.children[0].children;
            return [name.text, poster.url, card.action.params];
        })).toEqual(v1Carousel.items.map((item: any) => [item.title.text_content, item.poster_url, item.action.params]));
        expect(JSON.stringify(body)).not.toMatch(/play_video|"play/);
    });

    it('patches the heart on screen by the same id and in both directions', async () => {
        fakeTmdb.respond(routes(false));
        const heart = heartOf((await get(id, { ...BLUEPRINT, ...SIGNED_IN })).body);

        for (const next of [true, false]) {
            fakeTmdb.respond(toggleRoutes);

            const { status, body, headers } = await toggle(id, next);

            expect(status).toBe(200);
            expect(body).toMatchSnapshot();
            expect(headers).toStrictEqual({ vary: VARY, 'x-sdui-schema': '2', 'cache-control': 'private, no-store' });
            expect(body).not.toHaveProperty('icon_button');
            expect(body.patch).toHaveLength(1);
            const [{ id: patchId, node }] = body.patch;
            expect([patchId, node.id, node.type]).toEqual([heart.id, heart.id, heart.type]);
            expect(node.icon).toBe(next ? 'favorite' : 'favorite_border');
            expect(node.action.body).toEqual({ movie_id: id, favorite: !next });
            expectValidNode(node);
        }
    });

    it('serves v1, byte for byte, with Blueprint 0.6.0', async () => {
        fakeTmdb.respond(routes(false));

        const plain = await get(id, SIGNED_IN);
        const old = await get(id, { ...SIGNED_IN, ...OLD_BLUEPRINT });

        expect(JSON.stringify(old.body)).toBe(JSON.stringify(plain.body));
        expect(old.headers).toMatchObject({ vary: VARY, 'x-sdui-schema': '1' });
    });

    it('answers the toggle with the v1 body for Blueprint 0.6.0', async () => {
        fakeTmdb.respond(toggleRoutes);

        const plain = await toggle(id, true, {});
        const old = await toggle(id, true, OLD_BLUEPRINT);

        expect(JSON.stringify(old.body)).toBe(JSON.stringify(plain.body));
        expect(old.body).toHaveProperty('icon_button');
        expect(old.headers['x-sdui-schema']).toBe('1');
    });

    it('renders a rejected session signed out, as v1 does', async () => {
        fakeTmdb.respond({ ...routes(true), [`/${id === '42' ? 'movie/42' : 'tv/77'}/account_states`]: tmdbError(401, 3) });

        const { status, body, headers } = await get(id, { ...BLUEPRINT, ...SIGNED_IN });

        expect(status).toBe(200);
        expect(heartOf(body).icon).toBe('favorite_border');
        expect(headers).toMatchObject({ 'x-session-invalid': 'true', 'x-sdui-schema': '2' });
    });
});

describe('v2 detail edge cases', () => {
    it('shows a fallback for a missing backdrop and similar poster', async () => {
        fakeTmdb.respond({
            '/movie/42': { ...movieDetail, backdrop_path: null },
            '/movie/42/similar': { results: [movie(5, { poster_path: null, title: 'no poster' })] },
        });

        const { body } = await get('42', BLUEPRINT);
        const picture = body.body.children[0].children[0];
        const poster = body.body.children[4].children[0].children[0].children[0];

        expect(picture.url).toBeNull();
        expect(picture.fallback).toEqual({ color: '@surface_variant' });
        expect([poster.url, poster.fallback.text]).toEqual([null, 'NP']);
        expectValidBlueprint(body);
    });

    it('leaves the similar section out of a show without similar shows, but not out of a movie', async () => {
        fakeTmdb.respond({ '/tv/77': tvDetail, '/tv/77/similar': { results: [] } });
        const show = (await get('tv_77', BLUEPRINT)).body;

        fakeTmdb.respond({ '/movie/42': movieDetail, '/movie/42/similar': { results: [] } });
        const film = (await get('42', BLUEPRINT)).body;

        expect(show.body.children.map((node: any) => node.id)).toEqual(['hero', 'overview_title', 'overview']);
        expect(film.body.children.map((node: any) => node.id)).toEqual(
            ['hero', 'overview_title', 'overview', 'similar_header', 'similar_carousel'],
        );
        expectValidBlueprint(show);
        expectValidBlueprint(film);
    });

    it('keeps a similar show TMDB returns twice, with unique ids', async () => {
        fakeTmdb.respond({ '/tv/77': tvDetail, '/tv/77/similar': { results: [tvShow(9), tvShow(9)] } });

        const { body } = await get('tv_77', BLUEPRINT);
        const all = nodeIds(body);

        expect(new Set(all).size).toBe(all.length);
    });

    it('answers a signed-out toggle with the same 401 as v1', async () => {
        const { status, body, headers } = await invoke(favorite, {}, '/', { method: 'POST', headers: BLUEPRINT });

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SIGN_IN_REQUIRED'));
        expect(headers).toMatchObject({ vary: VARY });
    });

    it('answers a toggle with an expired session with the v1 error', async () => {
        fakeTmdb.respond({ '/account': tmdbError(401, 3) });

        const { status, body } = await invoke(favorite, {}, '/', {
            method: 'POST',
            body: { movie_id: '42', favorite: true },
            headers: { authorization: `Bearer ${SESSION}`, ...BLUEPRINT },
        });

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SESSION_EXPIRED'));
    });
});
