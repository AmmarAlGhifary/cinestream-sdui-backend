import { getMovie, getSimilar } from '../data/tmdb/repository';
import { requireMovieFields } from '../data/tmdb/validate';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildMovieDetailScreen } from '../screens/movieDetailScreen';
import type { Screen } from '../sdui/models';
import { favoriteState } from './favoriteState';

const SIMILAR_LIMIT = 10;

export interface MovieDetailResult {
    screen: Screen;
    /** A session was sent and TMDB rejected it, so the screen is the signed-out one. */
    sessionInvalid: boolean;
}

export async function getMovieDetailScreen(movieId: string, sessionId?: string): Promise<MovieDetailResult> {
    logger.info(`Fetching details for movie: ${movieId}`);

    const movie = await getMovie(movieId);
    const similarMovies = await getSimilar(movieId);

    logMissingImages(`detail ${movieId}`, [movie], ['poster_path', 'backdrop_path']);
    logMissingImages(`detail ${movieId} similar`, similarMovies);

    const similar = similarMovies.slice(0, SIMILAR_LIMIT);
    requireMovieFields(similar);

    const { isFavorite, sessionInvalid } = await favoriteState({ kind: "movie", id: movieId }, sessionId);

    const detailScreen = buildMovieDetailScreen(movieId, movie, similar, isFavorite);

    logger.info(`Successfully generated Detail blueprint for ${movieId}`);
    return { screen: detailScreen, sessionInvalid };
}
