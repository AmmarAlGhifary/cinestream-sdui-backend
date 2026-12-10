import { getMovie, getSimilar } from '../data/tmdb/repository';
import { requireMovieFields } from '../data/tmdb/validate';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildMovieDetailScreen } from '../screens/movieDetailScreen';
import { buildMovieDetailScreenV2, type DetailScreenV2 } from '../screens/v2/detailScreen';
import type { Screen } from '../sdui/models';
import { favoriteState } from './favoriteState';

const SIMILAR_LIMIT = 10;

export interface MovieDetailResult {
    screen: Screen | DetailScreenV2;
    /** A session was sent and TMDB rejected it, so the screen is the signed-out one. */
    sessionInvalid: boolean;
}

export async function getMovieDetailScreen(
    movieId: string,
    sessionId?: string,
    schema: SchemaVersion = 1,
): Promise<MovieDetailResult> {
    logger.info(`Fetching details for movie: ${movieId}`);

    const movie = await getMovie(movieId);
    const similarMovies = await getSimilar(movieId);

    logMissingImages(`detail ${movieId}`, [movie], ['poster_path', 'backdrop_path']);
    logMissingImages(`detail ${movieId} similar`, similarMovies);

    const similar = similarMovies.slice(0, SIMILAR_LIMIT);
    requireMovieFields(similar);

    const { isFavorite, sessionInvalid } = await favoriteState({ kind: "movie", id: movieId }, sessionId);

    const detailScreen = (schema === 2 ? buildMovieDetailScreenV2 : buildMovieDetailScreen)(movieId, movie, similar, isFavorite);

    logger.info(`Successfully generated Detail blueprint for ${movieId}`);
    return { screen: detailScreen, sessionInvalid };
}
