import { getAccount, getFavorites } from '../data/tmdb/accountRepository';
import { requireMovieFields } from '../data/tmdb/validate';
import { logger } from '../logging/logger';
import { buildAccountScreen } from '../screens/accountScreen';
import type { Screen } from '../sdui/models';

/** Nothing about the user (name, favorites) is logged beyond counts. */
export async function getAccountScreen(sessionId: string): Promise<Screen> {
    const account = await getAccount(sessionId);
    const [movies, tvShows] = await Promise.all([
        getFavorites(account.id, sessionId, "movies"),
        getFavorites(account.id, sessionId, "tv"),
    ]);

    requireMovieFields(movies);
    requireMovieFields(tvShows);

    const accountScreen = buildAccountScreen({ account, movies, tvShows });

    logger.info('Successfully generated Account blueprint', { movies: movies.length, tvShows: tvShows.length });
    return accountScreen;
}
