import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/movie_list_screen';
import { fakeTmdb } from './helpers/axiosMock';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { errorBody } from './helpers/errors';
import { invokeV2 as invoke } from './helpers/http';
import { similarTv, trending, tvShow } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

/** `null` leaves `movie_id` out. */
const get = (movieId: string | null = 'tv_77', listType = 'similar') =>
    invoke(handler, { list_type: listType, ...(movieId !== null && { movie_id: movieId }) });

const ids = (body: any) => body.body.children.map((item: any) => item.action.params.movie_id);

describe('GET /api/movie_list_screen?list_type=similar for a TV show', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns the list of similar shows', async () => {
        fakeTmdb.respond({ '/tv/77/similar': similarTv });

        const { status, body } = await get();

        expect(status).toBe(200);
        expectValidBlueprint(body);
        expect(fakeTmdb.requestedPaths()).toEqual(['/tv/77/similar']);
    });

    it('titles the screen "Similar Shows" and lists every show that has a poster', async () => {
        fakeTmdb.respond({ '/tv/77/similar': similarTv });

        const { body } = await get();

        expect(body.screen_id).toBe('movie_list_screen');
        expect(body.top_bar.title.text).toBe('Similar Shows');
        expect(body.body).toMatchObject({ type: 'list', id: 'movie_list' });
        expect(ids(body)).toEqual(
            ['600', ...Array.from({ length: 10 }, (_, i) => String(602 + i))].map((id) => `tv_${id}`),
        );
    });

    it('sends items with a tv_ id, a poster, a title, a rating and date subtitle and the detail action', async () => {
        fakeTmdb.respond({ '/tv/77/similar': { results: [tvShow(9, { vote_average: 7.25, first_air_date: '2024-05-06' })] } });

        const { body } = await get();

        const [item] = body.body.children;
        const [poster, texts] = item.children[0].children;
        const [title, , subtitle] = texts.children;
        expect(body.body.children).toHaveLength(1);
        expect([poster.url, title.text, subtitle.text]).toEqual(
            ['https://image.tmdb.org/t/p/w500/tv-poster-9.jpg', 'Show 9', '7.3 | 2024-05-06'],
        );
        expect(item.action).toEqual({ type: 'navigate', destination: 'movie_detail_screen', params: { movie_id: 'tv_9' } });
    });

    it('returns an empty list when no similar show has a poster', async () => {
        fakeTmdb.respond({ '/tv/77/similar': { results: [tvShow(1, { poster_path: null })] } });

        const { status, body } = await get();

        expect(status).toBe(200);
        expect(body.body.children).toEqual([]);
    });

    it('returns TV_NOT_FOUND when TMDB answers 404', async () => {
        fakeTmdb.respond({});

        const { status, body } = await get();

        expect(status).toBe(404);
        expect(body).toEqual(errorBody('TV_NOT_FOUND'));
    });

    it.each([
        ['a response without results', {}],
        ['results that are not a list', { results: 'x' }],
    ])('returns UPSTREAM_ERROR for %s', async (_label, similar) => {
        fakeTmdb.respond({ '/tv/77/similar': similar });

        const { status, body } = await get();

        expect(status).toBe(502);
        expect(body).toEqual(errorBody('UPSTREAM_ERROR'));
    });

    describe('with unusable entries among the similar shows', () => {
        const bad = [
            null,
            tvShow(1, { name: undefined }),
            tvShow(2, { name: '' }),
            tvShow(3, { id: 'abc' }),
            tvShow(4, { vote_average: undefined }),
            'text',
            7,
        ];

        it('lists the good shows and warns once with the count', async () => {
            const warnings: string[] = [];
            vi.spyOn(console, 'warn').mockImplementation((line) => warnings.push(String(line)));
            fakeTmdb.respond({ '/tv/77/similar': { results: [bad[0], tvShow(10), bad[1], bad[2], tvShow(11), ...bad.slice(3)] } });

            const { status, body } = await get();

            expect(status).toBe(200);
            expect(ids(body)).toEqual(['tv_10', 'tv_11']);
            expect(warnings.filter((line) => line.includes('skipped'))).toHaveLength(1);
            expect(warnings.find((line) => line.includes('skipped'))).toContain('skipped 7/9 shows');
        });

        it('returns the usual empty list when none is usable', async () => {
            fakeTmdb.respond({ '/tv/77/similar': { results: bad } });

            const { status, body } = await get();

            expect(status).toBe(200);
            expect(body.top_bar.title.text).toBe('Similar Shows');
            expect(body.body).toMatchObject({ type: 'list', id: 'movie_list', children: [] });
        });
    });

    it.each([
        ['absent', null, 'MISSING_PARAMETER'],
        ['tv_', 'tv_', 'INVALID_PARAMETER'],
        ['tv_abc', 'tv_abc', 'INVALID_PARAMETER'],
        ['TV_77', 'TV_77', 'INVALID_PARAMETER'],
    ] as const)('returns %s as %s without calling TMDB', async (_label, movieId, code) => {
        const { status, body } = await get(movieId);

        expect(status).toBe(400);
        expect(body).toEqual(errorBody(code));
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it('ignores a tv_ id on the other lists', async () => {
        fakeTmdb.respond({ '/trending/movie/week': trending });

        const { status, body } = await get('tv_77', 'trending');

        expect(status).toBe(200);
        expect(body.top_bar.title.text).toBe('Trending Movies');
        expect(fakeTmdb.requestedPaths()).toEqual(['/trending/movie/week']);
    });
});
