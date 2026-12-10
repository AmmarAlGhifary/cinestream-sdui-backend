import { getSimilarTv, getTv } from '../data/tmdb/repository';
import { usableTvShows } from '../data/tmdb/validate';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { logMissingImages } from '../logging/missingImages';
import { buildTvDetailScreen } from '../screens/tvDetailScreen';
import { tvContentId } from '../screens/shared';
import { buildTvDetailScreenV2 } from '../screens/v2/detailScreen';
import { favoriteState } from './favoriteState';
import type { MovieDetailResult } from './getMovieDetailScreen';

const SIMILAR_LIMIT = 10;

/** @param tvId the show's TMDB id, as digits. */
export async function getTvDetailScreen(
    tvId: string,
    sessionId?: string,
    schema: SchemaVersion = 1,
): Promise<MovieDetailResult> {
    const contentId = tvContentId(tvId);
    logger.info(`Fetching details for show: ${contentId}`);

    const show = await getTv(tvId);
    const similarShows = await getSimilarTv(tvId);

    logMissingImages(`detail ${contentId}`, [show], ['poster_path', 'backdrop_path']);
    logMissingImages(`detail ${contentId} similar`, similarShows);

    // Skip unusable shows before taking the first ten, so the row stays full.
    const similar = usableTvShows(`detail ${contentId} similar`, similarShows).slice(0, SIMILAR_LIMIT);

    const { isFavorite, sessionInvalid } = await favoriteState({ kind: "tv", id: tvId }, sessionId);

    const detailScreen = (schema === 2 ? buildTvDetailScreenV2 : buildTvDetailScreen)(contentId, show, similar, isFavorite);

    logger.info(`Successfully generated Detail blueprint for ${contentId}`);
    return { screen: detailScreen, sessionInvalid };
}
