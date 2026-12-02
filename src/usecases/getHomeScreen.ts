import type { TmdbTvShow } from '../data/tmdb/dtos';
import { getOnTheAirTv, getTrending, getUpcoming } from '../data/tmdb/repository';
import { requireMovieFields } from '../data/tmdb/validate';
import { AppError } from '../errors/appError';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildHomeScreen } from '../screens/homeScreen';
import { displayTitle } from '../screens/shared';
import type { Screen } from '../sdui/models';

const CAROUSEL_SIZE = 10;

function hasPoster(show: TmdbTvShow): boolean {
    return Boolean(show.poster_path);
}

export async function getHomeScreen(): Promise<Screen> {
    const trendingMovies = await getTrending();
    const upcomingMovies = await getUpcoming();
    const onTheAirTv = await getOnTheAirTv();

    if (trendingMovies.length === 0) {
        throw new AppError("CONTENT_UNAVAILABLE", { detail: "TMDB returned no trending movies" });
    }

    logMissingImages('home trending', trendingMovies, ['poster_path', 'backdrop_path']);
    logMissingImages('home upcoming', upcomingMovies);
    logMissingImages('home tv', onTheAirTv);

    // The first trending movie is the hero, so the carousel starts after it.
    const hero = trendingMovies[0];
    const trending = trendingMovies.slice(1, CAROUSEL_SIZE + 1);
    const upcoming = upcomingMovies.slice(0, CAROUSEL_SIZE);
    // Skip shows without a poster before taking the first ten, so the row stays full.
    const tvShows = onTheAirTv.filter(hasPoster).slice(0, CAROUSEL_SIZE);

    requireMovieFields([hero, ...trending, ...upcoming, ...tvShows]);

    const homeScreen = buildHomeScreen({ hero, trending, upcoming, tvShows });

    logger.info('Successfully generated SDUI blueprint', {
        hero: displayTitle(hero),
        trending: trending.length,
        upcoming: upcoming.length,
        tvShows: tvShows.length,
    });
    return homeScreen;
}
