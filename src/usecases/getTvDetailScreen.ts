import { getSimilarTv, getTv } from '../data/tmdb/repository';
import { hasPoster, requireTvFields } from '../data/tmdb/validate';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildTvDetailScreen } from '../screens/tvDetailScreen';
import { tvContentId } from '../screens/shared';
import { favoriteState } from './favoriteState';
import type { MovieDetailResult } from './getMovieDetailScreen';

const SIMILAR_LIMIT = 10;

/** @param tvId the show's TMDB id, as digits. */
export async function getTvDetailScreen(tvId: string, sessionId?: string): Promise<MovieDetailResult> {
    const contentId = tvContentId(tvId);
    logger.info(`Fetching details for show: ${contentId}`);

    const show = await getTv(tvId);
    const similarShows = await getSimilarTv(tvId);

    logMissingImages(`detail ${contentId}`, [show], ['poster_path', 'backdrop_path']);
    logMissingImages(`detail ${contentId} similar`, similarShows);

    // Skip shows without a poster before taking the first ten, so the row stays full.
    const similar = similarShows.filter(hasPoster).slice(0, SIMILAR_LIMIT);
    requireTvFields(similar);

    const { isFavorite, sessionInvalid } = await favoriteState({ kind: "tv", id: tvId }, sessionId);

    const detailScreen = buildTvDetailScreen(contentId, show, similar, isFavorite);

    logger.info(`Successfully generated Detail blueprint for ${contentId}`);
    return { screen: detailScreen, sessionInvalid };
}
