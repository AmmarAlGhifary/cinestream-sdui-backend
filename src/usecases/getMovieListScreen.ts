import type { TmdbMovie } from '../data/tmdb/dtos';
import { getSimilar, getSimilarTv, getTrending, getUpcoming } from '../data/tmdb/repository';
import { requireMovieFields, usableTvShows } from '../data/tmdb/validate';
import type { ContentId } from '../http/params';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildMovieListScreen, buildTvListScreen } from '../screens/movieListScreen';
import { buildMovieListScreenV2, buildTvListScreenV2 } from '../screens/v2/movieListScreen';
import type { BlueprintScreen } from '../sdui/blueprint/types';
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

async function getSimilarShowsScreen(tvId: string, schema: SchemaVersion): Promise<Screen | BlueprintScreen> {
    const shows = await getSimilarTv(tvId);

    logMissingImages('list similar shows', shows);

    // A card has no placeholder for a missing poster, so those shows are left out too.
    const usable = usableTvShows('list similar shows', shows, { rating: true });

    const listScreen = (schema === 2 ? buildTvListScreenV2 : buildTvListScreen)("Similar Shows", usable);

    logger.info('Successfully generated List blueprint for similar shows', { items: usable.length });
    return listScreen;
}

/**
 * `content` is required by the "similar" list, already validated, and unused by
 * the others. A TV show gets the list of similar shows.
 */
export async function getMovieListScreen(
    listType: ListType,
    content?: ContentId,
    schema: SchemaVersion = 1,
): Promise<Screen | BlueprintScreen> {
    if (listType === "similar" && content?.kind === "tv") {
        return getSimilarShowsScreen(content.id, schema);
    }

    const { pageTitle, fetch } = LIST_SOURCES[listType];
    const movies = await fetch(content?.id);

    logMissingImages(`list ${listType}`, movies);

    requireMovieFields(movies, { rating: true });

    const listScreen = (schema === 2 ? buildMovieListScreenV2 : buildMovieListScreen)(pageTitle, movies);

    logger.info(`Successfully generated List blueprint for ${listType}`, { items: movies.length });
    return listScreen;
}
