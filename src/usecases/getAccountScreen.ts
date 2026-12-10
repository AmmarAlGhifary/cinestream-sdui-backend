import { getAccount, getFavorites } from '../data/tmdb/accountRepository';
import { requireMovieFields } from '../data/tmdb/validate';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { buildAccountScreen } from '../screens/accountScreen';
import { buildAccountScreenV2 } from '../screens/v2/accountScreen';
import type { BlueprintScreen } from '../sdui/blueprint/types';
import type { Screen } from '../sdui/models';

/** Nothing about the user (name, favorites) is logged beyond counts. */
export async function getAccountScreen(sessionId: string, schema: SchemaVersion = 1): Promise<Screen | BlueprintScreen> {
    const account = await getAccount(sessionId);
    const [movies, tvShows] = await Promise.all([
        getFavorites(account.id, sessionId, "movies"),
        getFavorites(account.id, sessionId, "tv"),
    ]);

    requireMovieFields(movies);
    requireMovieFields(tvShows);

    const accountScreen = (schema === 2 ? buildAccountScreenV2 : buildAccountScreen)({ account, movies, tvShows });

    logger.info('Successfully generated Account blueprint', { movies: movies.length, tvShows: tvShows.length });
    return accountScreen;
}
