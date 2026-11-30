import { AppError } from '../../errors/appError';

/** The fields checked, on a movie or TV show. */
interface Shown {
    id?: unknown;
    vote_average?: unknown;
}

/**
 * Throw `UPSTREAM_ERROR` unless every movie has what its screen cannot be built
 * without: an `id`, plus a numeric `vote_average` when `rating` is set.
 * Check only the movies that are actually shown.
 */
export function requireMovieFields(movies: Shown[], { rating = false } = {}) {
    const usable = movies.every(
        (movie) => movie?.id != null && (!rating || typeof movie.vote_average === "number"),
    );
    if (!usable) {
        throw new AppError("UPSTREAM_ERROR", { detail: "TMDB returned a movie without the expected fields" });
    }
}
