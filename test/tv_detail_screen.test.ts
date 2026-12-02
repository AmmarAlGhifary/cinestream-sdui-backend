import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/movie_detail_screen';
import { fakeTmdb } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';
import { similarTv, tvDetail, tvShow } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const routes = { '/tv/77': tvDetail, '/tv/77/similar': similarTv };

const get = (movieId = 'tv_77', headers: Record<string, string> = {}) =>
    invoke(handler, { movie_id: movieId }, '/', { headers });

const children = (body: any): any[] => body.body.children;

describe('GET /api/movie_detail_screen for a TV show', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns the TV detail screen', async () => {
        fakeTmdb.respond(routes);

        const { status, body, headers } = await get();

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expect(headers['cache-control']).toBeUndefined();
        expect(fakeTmdb.requestedPaths()).toEqual(['/tv/77', '/tv/77/similar']);
    });

    it('lays out the hero, overview and similar shows like a movie', async () => {
        fakeTmdb.respond(routes);

        const { body } = await get();
        const [hero, overviewHeader, overview, similarHeader, carousel] = children(body);

        expect(body.screen_id).toBe('movie_detail_screen');
        expect(hero).toStrictEqual({
            type: 'featured_hero_detail',
            image_url: 'https://image.tmdb.org/t/p/w780/tv-backdrop-77.jpg',
            title: { type: 'section_header', title: { type: 'text', text_content: 'Night Shift' } },
            description1: { type: 'text', text_content: '⭐ 8.5/10' },
            description2: { type: 'text', text_content: '2025-09-01' },
            description3: { type: 'text', text_content: '3 seasons' },
        });
        expect(overviewHeader).toStrictEqual({
            type: 'section_header_detail',
            title: { type: 'text', text_content: 'Overview' },
        });
        expect(overview).toStrictEqual({ type: 'text', text_content: 'Overview of show 77.' });
        expect(similarHeader).toStrictEqual({
            type: 'section_header',
            title: { type: 'text', text_content: 'Similar Shows' },
            action_button: {
                type: 'text_button',
                text: 'See All',
                action: {
                    type: 'navigation_action',
                    destination: 'movie_list_screen',
                    params: { list_type: 'similar', movie_id: 'tv_77' },
                },
            },
        });
        expect(carousel).toMatchObject({ type: 'movie_carousel', carousel_id: 'similar_carousel', item_type: 'movie_card' });
        expect(children(body)).toHaveLength(5);
    });

    it('has no play button, profile header or navigation icon', async () => {
        fakeTmdb.respond(routes);

        const { body } = await get();

        expect(JSON.stringify(body)).not.toMatch(/play|profile_header|navigation_icon|"button"/);
    });

    it('has the movie toolbar: a heart for the show and a share button', async () => {
        fakeTmdb.respond(routes);

        const { body } = await get();

        expect(body.toolbar).toStrictEqual({
            type: 'app_bar',
            title: { type: 'toolbar_title', text_content: 'CineStream', alignment: 'start', style: 'headline' },
            actions: [
                {
                    type: 'icon_button',
                    icon_name: 'favorite_border',
                    action: {
                        type: 'api_action',
                        endpoint: '/api/favorite',
                        method: 'POST',
                        body: { movie_id: 'tv_77', favorite: true },
                    },
                },
                {
                    type: 'icon_button',
                    icon_name: 'share',
                    action: { type: 'share_action', content: 'Check out Night Shift on CineStream!' },
                },
            ],
        });
    });

    it('sends similar shows as cards that open their own detail screen, ten at most, none without a poster', async () => {
        fakeTmdb.respond(routes);

        const { body } = await get();
        const { items } = children(body)[4];

        expect(items.map((card: any) => card.movie_id)).toEqual(
            ['600', '602', '603', '604', '605', '606', '607', '608', '609', '610'].map((id) => `tv_${id}`),
        );
        expect(items[0]).toStrictEqual({
            type: 'movie_card',
            movie_id: 'tv_600',
            poster_url: 'https://image.tmdb.org/t/p/w500/tv-poster-600.jpg',
            title: { type: 'text', text_content: 'Show 600' },
            action: { type: 'navigation_action', destination: 'movie_detail_screen', params: { movie_id: 'tv_600' } },
        });
    });

    it.each([
        [1, '1 season'],
        [2, '2 seasons'],
        [0, '0 seasons'],
    ])('writes %i seasons as "%s"', async (count, expected) => {
        fakeTmdb.respond({ ...routes, '/tv/77': { ...tvDetail, number_of_seasons: count } });

        const { body } = await get();

        expect(children(body)[0].description3.text_content).toBe(expected);
    });

    it.each([
        ['no similar shows', { results: [] }],
        ['only similar shows without a poster', { results: [tvShow(1, { poster_path: null }), tvShow(2, { poster_path: '' })] }],
    ])('leaves out the similar header and carousel for %s', async (_label, similar) => {
        fakeTmdb.respond({ ...routes, '/tv/77/similar': similar });

        const { status, body } = await get();

        expect(status).toBe(200);
        expect(children(body).map((child) => child.type)).toEqual([
            'featured_hero_detail',
            'section_header_detail',
            'text',
        ]);
    });

    it.each([
        ['the show', { '/tv/77/similar': similarTv }],
        ['the similar shows', { '/tv/77': tvDetail }],
    ])('returns TV_NOT_FOUND when TMDB has no 404 answer for %s', async (_label, answered) => {
        fakeTmdb.respond(answered);

        const { status, body } = await get();

        expect(status).toBe(404);
        expect(body).toEqual(errorBody('TV_NOT_FOUND'));
    });

    it.each([
        ['without a rating', { ...tvDetail, vote_average: undefined }],
        ['without a season count', { ...tvDetail, number_of_seasons: undefined }],
        ['without a name', { ...tvDetail, name: '' }],
        ['without an id', { ...tvDetail, id: undefined }],
        ['as an empty body', null],
    ])('returns UPSTREAM_ERROR for a show %s', async (_label, show) => {
        fakeTmdb.respond({ ...routes, '/tv/77': show });

        const { status, body } = await get();

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });

    describe('with unusable entries among the similar shows', () => {
        const bad = [null, tvShow(1, { name: undefined }), tvShow(2, { name: '' }), tvShow(3, { id: 'abc' }), 'text', 7];

        it('shows the good shows and warns once with the count', async () => {
            const warnings: string[] = [];
            vi.spyOn(console, 'warn').mockImplementation((line) => warnings.push(String(line)));
            fakeTmdb.respond({ ...routes, '/tv/77/similar': { results: [bad[0], tvShow(10), bad[1], bad[2], tvShow(11), bad[3], bad[4], bad[5]] } });

            const { status, body } = await get();

            expect(status).toBe(200);
            expect(children(body)[4].items.map((card: any) => card.movie_id)).toEqual(['tv_10', 'tv_11']);
            expect(warnings.filter((line) => line.includes('skipped'))).toHaveLength(1);
            expect(warnings.find((line) => line.includes('skipped'))).toContain('skipped 6/8 shows');
        });

        it('takes ten good shows even when bad ones come first', async () => {
            const good = Array.from({ length: 12 }, (_, i) => tvShow(100 + i));
            fakeTmdb.respond({ ...routes, '/tv/77/similar': { results: [...bad, ...good] } });

            const { status, body } = await get();

            expect(status).toBe(200);
            expect(children(body)[4].items.map((card: any) => card.movie_id)).toEqual(
                good.slice(0, 10).map(({ id }) => `tv_${id}`),
            );
        });

        it('leaves out the similar header and carousel when none is usable', async () => {
            fakeTmdb.respond({ ...routes, '/tv/77/similar': { results: bad } });

            const { status, body } = await get();

            expect(status).toBe(200);
            expect(children(body).map((child) => child.type)).toEqual([
                'featured_hero_detail',
                'section_header_detail',
                'text',
            ]);
        });

        it('still fails for a broken main show', async () => {
            fakeTmdb.respond({ ...routes, '/tv/77': { ...tvDetail, name: undefined } });

            const { status, body } = await get();

            expect(status).toBe(502);
            expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
        });
    });

    it.each(['tv_', 'tv_abc', 'tv_0', 'tv_01', 'TV_77', 'tv_77/../x'])(
        'returns INVALID_PARAMETER for %j without calling TMDB',
        async (movieId) => {
            const { status, body } = await get(movieId);

            expect(status).toBe(400);
            expect(body).toEqual(errorBody('INVALID_PARAMETER'));
            expect(fakeTmdb.requestedPaths()).toEqual([]);
        },
    );
});

describe('a movie id is unaffected', () => {
    beforeEach(() => fakeTmdb.reset());

    it('still reads /movie, not /tv', async () => {
        fakeTmdb.respond({});

        const { status, body } = await get('77');

        expect(status).toBe(404);
        expect(body).toEqual(errorBody('MOVIE_NOT_FOUND'));
        expect(fakeTmdb.requestedPaths()).toEqual(['/movie/77']);
    });
});
