import { getAccount, getFavorites } from '../data/tmdb/accountRepository';
import { requireMovieFields } from '../data/tmdb/validate';
import { logger } from '../logging/logger';
import { buildAccountScreenV2 } from '../screens/v2/accountScreen';
import type { BlueprintScreen } from '../sdui/blueprint/types';

/** Nothing about the user (name, favorites) is logged beyond counts. */
export async function getAccountScreen(sessionId: string): Promise<BlueprintScreen> {
    const account = await getAccount(sessionId);
    const [movies, tvShows] = await Promise.all([
        getFavorites(account.id, sessionId, "movies"),
        getFavorites(account.id, sessionId, "tv"),
    ]);

    requireMovieFields(movies);
    requireMovieFields(tvShows);

    const accountScreen = buildAccountScreenV2({ account, movies, tvShows });

    logger.info('Successfully generated Account blueprint', { movies: movies.length, tvShows: tvShows.length });
    return accountScreen;
}
