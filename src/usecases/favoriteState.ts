import { getFavoriteState } from '../data/tmdb/accountRepository';
import { AppError } from '../errors/appError';
import { formatContentId, type ContentId } from '../http/params';
import { logger } from '../logging/logger';

export interface FavoriteState {
    isFavorite: boolean;
    /** A session was sent and TMDB rejected it, so the screen is the signed-out one. */
    sessionInvalid: boolean;
}

/** A rejected session never fails the screen; other failures do. */
export async function favoriteState(content: ContentId, sessionId: string | undefined): Promise<FavoriteState> {
    if (sessionId === undefined) {
        return { isFavorite: false, sessionInvalid: false };
    }
    try {
        return { isFavorite: await getFavoriteState(content, sessionId), sessionInvalid: false };
    } catch (error) {
        if (error instanceof AppError && error.code === "SESSION_EXPIRED") {
            logger.warn(`Invalid session on detail ${formatContentId(content)}, rendering signed out`);
            return { isFavorite: false, sessionInvalid: true };
        }
        throw error;
    }
}
