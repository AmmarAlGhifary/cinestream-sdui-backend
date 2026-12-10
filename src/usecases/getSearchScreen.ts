import { searchMovies } from '../data/tmdb/repository';
import { requireMovieFields } from '../data/tmdb/validate';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildEmptySearchScreen, buildSearchScreen } from '../screens/searchScreen';
import { buildEmptySearchScreenV2, buildSearchScreenV2 } from '../screens/v2/searchScreen';
import type { BlueprintScreen } from '../sdui/blueprint/types';
import type { Screen } from '../sdui/models';

/** Fetches and validates once, then renders in the format the client was served. */
export async function getSearchScreen(query: string | undefined, schema: SchemaVersion = 1): Promise<Screen | BlueprintScreen> {
    if (!query) {
        return schema === 2 ? buildEmptySearchScreenV2() : buildEmptySearchScreen();
    }

    const movies = await searchMovies(query);

    logMissingImages(`search "${query}"`, movies);

    requireMovieFields(movies);

    const searchScreen = schema === 2 ? buildSearchScreenV2(movies) : buildSearchScreen(movies);

    logger.info('Successfully generated Search blueprint', { query, items: movies.length, schema });
    return searchScreen;
}
