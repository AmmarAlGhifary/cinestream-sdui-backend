import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/home';
import { fakeTmdb } from './helpers/axiosMock';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { errorBody } from './helpers/errors';
import { invokeV2 as invoke } from './helpers/http';
import { onTheAir, trending, tvShow, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

describe('GET /api/home', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns the home screen', async () => {
        fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': onTheAir });

        const { status, body } = await invoke(handler);

        expect(status).toBe(200);
        expectValidBlueprint(body);
        expect(fakeTmdb.requestedPaths()).toEqual(['/movie/upcoming', '/trending/movie/week', '/tv/on_the_air']);
    });

    describe('Latest TV Shows', () => {
        const tvSection = async (tvResponse: unknown) => {
            fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': tvResponse });
            const { status, body } = await invoke(handler);
            const children: any[] = body.body.children;
            return { status, children, at: children.findIndex((child) => child.id === 'tv_header') };
        };

        it('adds a header without See All, then a carousel after Coming Soon', async () => {
            const { children, at } = await tvSection(onTheAir);

            expect(children[at].children.map((node: any) => node.text)).toEqual(['Latest TV Shows']);
            expect(at).toBe(children.length - 2);
            expect(children[at - 1].id).toBe('upcoming_carousel');
            expect(children.at(-1)).toMatchObject({ type: 'list', id: 'tv_carousel', orientation: 'horizontal' });
        });

        it('sends cards with a tv_ id, a poster and title, and the action that opens the TV detail screen', async () => {
            const { children } = await tvSection({ results: [tvShow(77, { name: 'Night Shift' })] });
            const [card] = children.at(-1).children;
            const [poster, title] = card.children[0].children;

            expect([card.id, poster.url, title.text]).toEqual(
                ['tv_tv_77', 'https://image.tmdb.org/t/p/w500/tv-poster-77.jpg', 'Night Shift'],
            );
            expect(card.action).toEqual({ type: 'navigate', destination: 'movie_detail_screen', params: { movie_id: 'tv_77' } });
        });

        it('skips shows without a poster and keeps the first ten', async () => {
            const { children } = await tvSection(onTheAir);

            expect(children.at(-1).children.map((card: any) => card.action.params.movie_id)).toEqual(
                ['500', '502', '503', '504', '505', '506', '507', '508', '509', '510'].map((id) => `tv_${id}`),
            );
        });

        it.each([
            ['no shows', { results: [] }],
            ['only shows without a poster', { results: [tvShow(1, { poster_path: null }), tvShow(2, { poster_path: undefined })] }],
        ])('adds neither the header nor the carousel for %s', async (_label, tvResponse) => {
            const { status, children, at } = await tvSection(tvResponse);

            expect(status).toBe(200);
            expect(at).toBe(-1);
            expect(children.map((child) => child.id)).toEqual(
                ['hero', 'trending_header', 'trending_carousel', 'upcoming_header', 'upcoming_carousel'],
            );
        });
    });

    it('returns CONTENT_UNAVAILABLE when trending is empty', async () => {
        fakeTmdb.respond({ '/trending/movie/week': { results: [] }, '/movie/upcoming': upcoming, '/tv/on_the_air': onTheAir });

        const { status, body } = await invoke(handler);

        expect(status).toBe(503);
        expect(body).toEqual(errorBody('CONTENT_UNAVAILABLE'));
    });

    it('returns UPSTREAM_ERROR when trending has no results field', async () => {
        fakeTmdb.respond({ '/trending/movie/week': {}, '/movie/upcoming': upcoming });

        const { status, body } = await invoke(handler);

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });

    it('returns UPSTREAM_ERROR when TMDB requests fail', async () => {
        fakeTmdb.fail();

        const { status, body } = await invoke(handler);

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });

    it('returns UPSTREAM_ERROR when only the upcoming request fails', async () => {
        fakeTmdb.respond({ '/trending/movie/week': trending });

        const { status, body } = await invoke(handler);

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });
});
