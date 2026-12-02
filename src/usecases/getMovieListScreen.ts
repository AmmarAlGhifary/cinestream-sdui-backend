import type { TmdbMovie } from '../data/tmdb/dtos';
import { getSimilar, getSimilarTv, getTrending, getUpcoming } from '../data/tmdb/repository';
import { hasPoster, requireMovieFields, requireTvFields } from '../data/tmdb/validate';
import type { ContentId } from '../http/params';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildMovieListScreen, buildTvListScreen } from '../screens/movieListScreen';
import type { Screen } from '../sdui/models';

export type ListType = "trending" | "upcoming" | "similar";

interface ListSource {
    pageTitle: string;
    fetch: (movieId: string | undefined) => Promise<TmdbMovie[]>;
}

const LIST_SOURCES: Record<ListType, ListSource> = {
    trending: { pageTitle: "Trending Movies", fetch: () => getTrending() },
    upcoming: { pageTitle: "Upcoming Movies", fetch: () => getUpcoming() },
    similar: { pageTitle: "Similar Movies", fetch: fetchSimilar },
};

async function fetchSimilar(movieId: string | undefined): Promise<TmdbMovie[]> {
    if (movieId === undefined) {
        throw new Error('The "similar" list needs a movieId');
    }
    return getSimilar(movieId);
}

export function isListType(value: unknown): value is ListType {
    // Own keys only, so values such as "toString" are rejected.
    return typeof value === "string" && Object.hasOwn(LIST_SOURCES, value);
}

async function getSimilarShowsScreen(tvId: string): Promise<Screen> {
    const shows = await getSimilarTv(tvId);

    logMissingImages('list similar shows', shows);

    // A card has no placeholder for a missing poster, so those shows are left out.
    const withPoster = shows.filter(hasPoster);
    requireTvFields(withPoster, { rating: true });

    const listScreen = buildTvListScreen("Similar Shows", withPoster);

    logger.info('Successfully generated List blueprint for similar shows', { items: withPoster.length });
    return listScreen;
}

/**
 * `content` is required by the "similar" list, already validated, and unused by
 * the others. A TV show gets the list of similar shows.
 */
export async function getMovieListScreen(
    listType: ListType,
    content?: ContentId,
): Promise<Screen> {
    if (listType === "similar" && content?.kind === "tv") {
        return getSimilarShowsScreen(content.id);
    }

    const { pageTitle, fetch } = LIST_SOURCES[listType];
    const movies = await fetch(content?.id);

    logMissingImages(`list ${listType}`, movies);

    requireMovieFields(movies, { rating: true });

    const listScreen = buildMovieListScreen(pageTitle, movies);

    logger.info(`Successfully generated List blueprint for ${listType}`, { items: movies.length });
    return listScreen;
}
