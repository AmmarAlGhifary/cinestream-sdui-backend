import type { AxiosError } from 'axios';
import { PLAYBACK_METADATA_TIMEOUT_MS, TMDB_BASE_URL, getTmdbApiKey } from '../../config/tmdb';
import { AppError } from '../../errors/appError';
import { tmdbGet, type TmdbRequestOptions } from './client';
import type { TmdbMovie, TmdbMovieDetail, TmdbTvDetail, TmdbTvShow } from './dtos';
import { requireMovieFields, requireTvDetailFields } from './validate';

export function endpoint(path: string): string {
    return `${TMDB_BASE_URL}${path}?api_key=${getTmdbApiKey()}`;
}

async function getResults<T>(url: string): Promise<T[]> {
    const response = await tmdbGet<{ results: T[] }>(url);
    const results = response.data?.results;
    if (!Array.isArray(results)) {
        throw new AppError("UPSTREAM_ERROR", { detail: "TMDB response has no results array" });
    }
    return results;
}

function getMovies(url: string): Promise<TmdbMovie[]> {
    return getResults<TmdbMovie>(url);
}

/** For requests about one movie, where a TMDB 404 means the movie does not exist. */
export async function forMovie<T>(request: () => Promise<T>): Promise<T> {
    try {
        return await request();
    } catch (error) {
        if ((error as AxiosError).response?.status === 404) {
            throw new AppError("MOVIE_NOT_FOUND", { cause: error });
        }
        throw error;
    }
}

/** For requests about one TV show, where a TMDB 404 means the show does not exist. */
export async function forTv<T>(request: () => Promise<T>): Promise<T> {
    try {
        return await request();
    } catch (error) {
        if ((error as AxiosError).response?.status === 404) {
            throw new AppError("TV_NOT_FOUND", { cause: error });
        }
        throw error;
    }
}

export function getTrending(): Promise<TmdbMovie[]> {
    return getMovies(endpoint('/trending/movie/week'));
}

export function getUpcoming(): Promise<TmdbMovie[]> {
    return getMovies(endpoint('/movie/upcoming'));
}

/** TV shows that have an episode airing in the coming week. */
export function getOnTheAirTv(): Promise<TmdbTvShow[]> {
    return getResults<TmdbTvShow>(endpoint('/tv/on_the_air'));
}

export async function getMovie(movieId: string, options?: TmdbRequestOptions): Promise<TmdbMovieDetail> {
    const response = await forMovie(() =>
        tmdbGet<TmdbMovieDetail>(endpoint(`/movie/${encodeURIComponent(movieId)}`), options),
    );
    requireMovieFields([response.data], { rating: true });
    return response.data;
}

export async function getTv(tvId: string): Promise<TmdbTvDetail> {
    const response = await forTv(() => tmdbGet<TmdbTvDetail>(endpoint(`/tv/${encodeURIComponent(tvId)}`)));
    requireTvDetailFields(response.data);
    return response.data;
}

export function getSimilarTv(tvId: string): Promise<TmdbTvShow[]> {
    return forTv(() => getResults<TmdbTvShow>(endpoint(`/tv/${encodeURIComponent(tvId)}/similar`)));
}

/**
 * A movie's title and poster for the player, fetched with the short playback
 * timeout. Throws like `getMovie`, and also when there is no title.
 */
export async function getMoviePlaybackMetadata(
    movieId: string,
): Promise<Pick<TmdbMovie, "title" | "poster_path">> {
    const { title, poster_path } = await getMovie(movieId, { timeoutMs: PLAYBACK_METADATA_TIMEOUT_MS });
    if (typeof title !== "string" || !title) {
        throw new AppError("UPSTREAM_ERROR", { detail: "TMDB returned a movie without a title" });
    }
    return { title, poster_path: typeof poster_path === "string" && poster_path ? poster_path : null };
}

export function getSimilar(movieId: string): Promise<TmdbMovie[]> {
    return forMovie(() => getMovies(endpoint(`/movie/${encodeURIComponent(movieId)}/similar`)));
}

export function searchMovies(query: string): Promise<TmdbMovie[]> {
    const encoded = encodeURIComponent(query);
    return getMovies(`${TMDB_BASE_URL}/search/movie?query=${encoded}&api_key=${getTmdbApiKey()}`);
}
