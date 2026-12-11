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
const VARY = 'X-SDUI-Schema, X-Blueprint-Version';

const CONTENT = [
    {
        id: '42',
        title: 'The Answer',
        facts: ['⭐ 8.5/10', '2026-01-15', '118 minutes'],
        backdrop: 'https://image.tmdb.org/t/p/w780/backdrop-42.jpg',
        description: 'Overview of movie 42.',
        similarTitle: 'Similar Movies',
        similarIds: Array.from({ length: 10 }, (_, i) => String(300 + i)),
        routes: (favorited: boolean) => ({
            '/movie/42': movieDetail,
            '/movie/42/similar': similar,
            '/movie/42/account_states': { id: 42, favorite: favorited },
        }),
    },
    {
        id: 'tv_77',
        title: 'Night Shift',
        facts: ['⭐ 8.5/10', '2025-09-01', '3 seasons'],
        backdrop: 'https://image.tmdb.org/t/p/w780/tv-backdrop-77.jpg',
        description: 'Overview of show 77.',
        similarTitle: 'Similar Shows',
        similarIds: ['600', '602', '603', '604', '605', '606', '607', '608', '609', '610'].map((n) => `tv_${n}`),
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

describe.each(CONTENT)('GET /api/movie_detail_screen?movie_id=$id as Blueprint v2', (content) => {
    const { id, title, facts, backdrop, description, similarTitle, similarIds, routes } = content;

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

    it('has a top bar with the title, heart, share action and no back button', async () => {
        fakeTmdb.respond(routes(false));

        const { top_bar } = (await get(id, BLUEPRINT)).body;

        expect(top_bar.title.text).toBe('CineStream');
        expect(top_bar).not.toHaveProperty('navigation_icon');
        expect(top_bar.actions.map((action: any) => action.icon)).toEqual(['favorite_border', 'share']);
        expect(top_bar.actions[1].action).toEqual({ type: 'share_action', content: `Check out ${title} on CineStream!` });
    });

    it('shows the hero, overview and similar cards, and nothing that plays', async () => {
        fakeTmdb.respond(routes(false));

        const { body } = await get(id, BLUEPRINT);
        const [hero, , overview, header, carousel] = body.body.children;
        const [picture, texts] = hero.children;

        expect(hero.type).toBe('column');
        expect(picture).toMatchObject({
            type: 'image',
            url: backdrop,
            scale: 'crop',
            placeholder_color: '@surface_variant',
            modifier: { width: { type: 'fill' }, height: { type: 'exact', value: 250 } },
        });
        expect(picture).not.toHaveProperty('aspect_ratio');
        expect(texts.modifier).toEqual({ padding: { all: 10 } });
        const [heading, gap, ...lines] = texts.children;
        expect(gap).toMatchObject({ type: 'spacer', size: 5 });
        for (const line of lines) {
            expect(line).toMatchObject({ style: 'body', modifier: { text_color: '@on_background' } });
            expect(line).not.toHaveProperty('max_lines');
        }
        expect(JSON.stringify(body)).not.toContain('"gradient"');
        expect([heading, ...lines].map((node: any) => node.text)).toEqual([title, ...facts]);
        expect(overview.text).toBe(description);
        expect(header.children[0].text).toBe(similarTitle);
        expect(header.children[1].action).toEqual({
            type: 'navigate',
            destination: 'movie_list_screen',
            params: { list_type: 'similar', movie_id: id },
        });
        expect(carousel.orientation).toBe('horizontal');
        expect(carousel.children.map((card: any) => card.action.params.movie_id)).toEqual(similarIds);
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

    it('renders a rejected session signed out', async () => {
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

    it('answers a signed-out toggle with 401', async () => {
        const { status, body, headers } = await invoke(favorite, {}, '/', { method: 'POST', headers: BLUEPRINT });

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SIGN_IN_REQUIRED'));
        expect(headers).toMatchObject({ vary: VARY });
    });

    it('answers a toggle with an expired session with the error body', async () => {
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
