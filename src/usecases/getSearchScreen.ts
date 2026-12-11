import { searchMovies } from '../data/tmdb/repository';
import { requireMovieFields } from '../data/tmdb/validate';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildEmptySearchScreenV2, buildSearchScreenV2 } from '../screens/v2/searchScreen';
import type { BlueprintScreen } from '../sdui/blueprint/types';

export async function getSearchScreen(query: string | undefined): Promise<BlueprintScreen> {
    if (!query) {
        return buildEmptySearchScreenV2();
    }

    const movies = await searchMovies(query);

    logMissingImages(`search "${query}"`, movies);

    requireMovieFields(movies);

    const searchScreen = buildSearchScreenV2(movies);

    logger.info('Successfully generated Search blueprint', { query, items: movies.length });
    return searchScreen;
}
