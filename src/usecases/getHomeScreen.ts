import type { TmdbTvShow } from '../data/tmdb/dtos';
import { getOnTheAirTv, getTrending, getUpcoming } from '../data/tmdb/repository';
import { hasPoster, isTvShow, requireMovieFields } from '../data/tmdb/validate';
import { AppError } from '../errors/appError';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildHomeScreen } from '../screens/homeScreen';
import { displayTitle } from '../screens/shared';
import { buildHomeScreenV2 } from '../screens/v2/homeScreen';
import type { BlueprintScreen } from '../sdui/blueprint/types';
import type { Screen } from '../sdui/models';

const CAROUSEL_SIZE = 10;

/**
 * The shows for the Latest TV Shows row. The row is optional, so this never
 * rejects: a failed request, a malformed response or an unusable show only
 * leaves shows out, with a warning. An entry without an id or a name, or
 * without a poster (the card has no placeholder), is skipped.
 */
async function loadTvShows(): Promise<TmdbTvShow[]> {
    try {
        // Inside this async function, so a synchronous throw (a missing key) is caught too.
        const onTheAirTv = await getOnTheAirTv();
        logMissingImages('home tv', onTheAirTv);

        const identified = onTheAirTv.filter(isTvShow) as TmdbTvShow[];
        if (identified.length < onTheAirTv.length) {
            logger.warn(`home tv: skipped ${onTheAirTv.length - identified.length}/${onTheAirTv.length} shows without an id or a name`);
        }
        // Skip shows without a poster before taking the first ten, so the row stays full.
        return identified.filter(hasPoster).slice(0, CAROUSEL_SIZE);
    } catch (error) {
        logger.warn('home tv: leaving out Latest TV Shows', {
            reason: error instanceof Error ? error.message : String(error),
        });
        return [];
    }
}

export async function getHomeScreen(schema: SchemaVersion = 1): Promise<Screen | BlueprintScreen> {
    // All three requests run at once. The TV row cannot fail, so only the
    // two required lists are inspected below.
    const tvRequest = loadTvShows();
    const [trendingResult, upcomingResult] = await Promise.allSettled([getTrending(), getUpcoming()]);

    // Same precedence as when they were awaited one after the other: trending's
    // failure wins, then upcoming's, whichever happened to fail first.
    if (trendingResult.status === "rejected") {
        throw trendingResult.reason;
    }
    if (upcomingResult.status === "rejected") {
        throw upcomingResult.reason;
    }
    const trendingMovies = trendingResult.value;
    const upcomingMovies = upcomingResult.value;

    if (trendingMovies.length === 0) {
        throw new AppError("CONTENT_UNAVAILABLE", { detail: "TMDB returned no trending movies" });
    }

    logMissingImages('home trending', trendingMovies, ['poster_path', 'backdrop_path']);
    logMissingImages('home upcoming', upcomingMovies);

    // The first trending movie is the hero, so the carousel starts after it.
    const hero = trendingMovies[0];
    const trending = trendingMovies.slice(1, CAROUSEL_SIZE + 1);
    const upcoming = upcomingMovies.slice(0, CAROUSEL_SIZE);
    const tvShows = await tvRequest;

    requireMovieFields([hero, ...trending, ...upcoming]);

    const homeScreen = (schema === 2 ? buildHomeScreenV2 : buildHomeScreen)({ hero, trending, upcoming, tvShows });

    logger.info('Successfully generated SDUI blueprint', {
        hero: displayTitle(hero),
        trending: trending.length,
        upcoming: upcoming.length,
        tvShows: tvShows.length,
    });
    return homeScreen;
}
