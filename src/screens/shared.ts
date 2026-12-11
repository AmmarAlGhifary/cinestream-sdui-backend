import { TMDB_IMAGE_BASE_URL, TMDB_IMAGE_SIZES } from '../config/tmdb';
import type { TmdbMovie } from '../data/tmdb/dtos';
import { formatContentId } from '../http/params';

export const APP_TITLE = "CineStream";

// A null or missing path is interpolated as-is, matching the existing contract.
export function posterUrl(path: string | null): string {
    return `${TMDB_IMAGE_BASE_URL}/${TMDB_IMAGE_SIZES.poster}${path}`;
}

export function backdropUrl(path: string | null): string {
    return `${TMDB_IMAGE_BASE_URL}/${TMDB_IMAGE_SIZES.backdrop}${path}`;
}

export function displayTitle(movie: TmdbMovie): string {
    return movie.title || movie.name!;
}

/** How clients write a TV show's id: movies and shows share the `movie_id` slot. */
export function tvContentId(tvId: number | string): string {
    return formatContentId({ kind: "tv", id: tvId.toString() });
}
