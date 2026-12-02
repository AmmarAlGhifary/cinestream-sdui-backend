import { AppError } from '../../errors/appError';

/** The fields checked, on a movie or TV show. */
interface Shown {
    id?: unknown;
    vote_average?: unknown;
}

/**
 * Whether a TV list entry has what a card needs: an object with a numeric `id`
 * and a non-empty `name`. The TV row is optional, so the caller skips an entry
 * that fails this check instead of failing the screen.
 */
export function isTvShow(show: unknown): show is { id: number; name: string; poster_path?: unknown } {
    const { id, name } = (show ?? {}) as { id?: unknown; name?: unknown };
    return typeof id === "number" && Number.isFinite(id) && typeof name === "string" && name !== "";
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
