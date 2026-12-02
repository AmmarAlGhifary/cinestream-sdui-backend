import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMovie, getMoviePlaybackMetadata } from '../src/data/tmdb/repository';
import { fakeTmdb } from './helpers/axiosMock';
import { movieDetail } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

describe('getMoviePlaybackMetadata', () => {
    beforeEach(() => fakeTmdb.reset());

    it('returns only the title and poster, waiting at most 2 seconds', async () => {
        fakeTmdb.respond({ '/movie/42': movieDetail });

        await expect(getMoviePlaybackMetadata('42')).resolves.toEqual({
            title: movieDetail.title,
            poster_path: movieDetail.poster_path,
        });
        expect(fakeTmdb.requestTimeouts()).toEqual([2000]);
    });

    it.each([null, undefined, ''])('returns a null poster when TMDB sends %j', async (poster_path) => {
        fakeTmdb.respond({ '/movie/42': { ...movieDetail, poster_path } });

        await expect(getMoviePlaybackMetadata('42')).resolves.toMatchObject({ poster_path: null });
    });

    it('throws when the movie has no title', async () => {
        fakeTmdb.respond({ '/movie/42': { ...movieDetail, title: '' } });

        await expect(getMoviePlaybackMetadata('42')).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' });
    });

    it('leaves other movie requests on the default timeout', async () => {
        fakeTmdb.respond({ '/movie/42': movieDetail });

        await getMovie('42');

        expect(fakeTmdb.requestTimeouts()).toEqual([8000]);
    });
});
