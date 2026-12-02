import { AppError } from '../../errors/appError';
import { logger } from '../../logging/logger';
import type { TmdbTvShow } from './dtos';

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

/** Whether a movie or show has a poster; a card for one without it would have a broken image. */
export function hasPoster(show: { poster_path?: unknown }): boolean {
    return typeof show.poster_path === "string" && show.poster_path !== "";
}

/**
 * The entries of a TMDB list that a card can be made from: an object with an
 * id and a name (and a numeric rating when `rating` is set), then a poster.
 * Anything else is left out, and one warning counts the entries that were
 * malformed, so a single bad entry never fails the screen.
 */
export function usableTvShows(label: string, shows: unknown[], { rating = false } = {}): TmdbTvShow[] {
    const complete = shows.filter(
        (show) => isTvShow(show) && (!rating || typeof (show as { vote_average?: unknown }).vote_average === "number"),
    ) as TmdbTvShow[];
    if (complete.length < shows.length) {
        logger.warn(
            `${label}: skipped ${shows.length - complete.length}/${shows.length} shows without an id, a name${rating ? " or a rating" : ""}`,
        );
    }
    return complete.filter(hasPoster);
}

/**
 * Throw `UPSTREAM_ERROR` unless every show has what its screen cannot be built
 * without: an `id` and a `name`, plus a numeric `vote_average` when `rating`
 * is set. Check only the shows that are actually shown.
 */
export function requireTvFields(shows: unknown[], { rating = false } = {}) {
    const usable = shows.every(
        (show) => isTvShow(show) && (!rating || typeof (show as { vote_average?: unknown }).vote_average === "number"),
    );
    if (!usable) {
        throw new AppError("UPSTREAM_ERROR", { detail: "TMDB returned a show without the expected fields" });
    }
}

/** `requireTvFields` with a rating, plus the season count that the detail screen shows. */
export function requireTvDetailFields(show: unknown) {
    requireTvFields([show], { rating: true });
    if (!Number.isInteger((show as { number_of_seasons?: unknown }).number_of_seasons)) {
        throw new AppError("UPSTREAM_ERROR", { detail: "TMDB returned a show without a season count" });
    }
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
