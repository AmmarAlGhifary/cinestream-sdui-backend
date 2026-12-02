import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/home';
import { fakeTmdb } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';
import { onTheAir, trending, tvShow, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

describe('GET /api/home', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns the home screen', async () => {
        fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': onTheAir });

        const { status, body } = await invoke(handler);

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expect(fakeTmdb.requestedPaths()).toEqual(['/movie/upcoming', '/trending/movie/week', '/tv/on_the_air']);
    });

    describe('Latest TV Shows', () => {
        const tvSection = async (tvResponse: unknown) => {
            fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': tvResponse });
            const { status, body } = await invoke(handler);
            const children: any[] = body.body.children;
            return { status, children, at: children.findIndex((child) => child.title?.text_content === 'Latest TV Shows') };
        };

        it('adds a header without See All, then a carousel after Coming Soon', async () => {
            const { children, at } = await tvSection(onTheAir);

            expect(children.at(-2)).toStrictEqual({
                type: 'section_header',
                title: { type: 'text', text_content: 'Latest TV Shows' },
            });
            expect(at).toBe(children.length - 2);
            expect(children[at - 1].carousel_id).toBe('upcoming_carousel');
            expect(children.at(-1)).toMatchObject({ type: 'movie_carousel', carousel_id: 'tv_carousel', item_type: 'movie_card' });
        });

        it('sends cards with a tv_ id, a poster and title, and the action that opens the TV detail screen', async () => {
            const { children } = await tvSection({ results: [tvShow(77, { name: 'Night Shift' })] });

            expect(children.at(-1).items).toStrictEqual([
                {
                    type: 'movie_card',
                    movie_id: 'tv_77',
                    poster_url: 'https://image.tmdb.org/t/p/w500/tv-poster-77.jpg',
                    title: { type: 'text', text_content: 'Night Shift' },
                    action: {
                        type: 'navigation_action',
                        destination: 'movie_detail_screen',
                        params: { movie_id: 'tv_77' },
                    },
                },
            ]);
        });

        it('skips shows without a poster and keeps the first ten', async () => {
            const { children } = await tvSection(onTheAir);

            expect(children.at(-1).items.map((card: any) => card.movie_id)).toEqual(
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
            expect(children.map((child) => child.carousel_id ?? child.type)).toEqual([
                'featured_hero',
                'section_header',
                'trending_carousel',
                'section_header',
                'upcoming_carousel',
            ]);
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
