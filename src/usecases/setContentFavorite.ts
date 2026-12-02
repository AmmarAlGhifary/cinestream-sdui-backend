import { getAccount, setFavorite } from '../data/tmdb/accountRepository';
import { formatContentId, type ContentId } from '../http/params';
import { logger } from '../logging/logger';
import { favoriteButton } from '../screens/shared';

/**
 * Add the movie or show to, or remove it from, the signed-in user's favorites.
 * The response writes the id exactly as the client sent it (`550`, `tv_1399`),
 * because the client matches the toolbar button on that string.
 */
export async function setContentFavorite(sessionId: string, content: ContentId, favorite: boolean) {
    const account = await getAccount(sessionId);
    await setFavorite(account.id, sessionId, content, favorite);

    const movieId = formatContentId(content);
    logger.info(`Set favorite for ${content.kind === "tv" ? "show" : "movie"} ${content.id}`, { favorite });
    return {
        movie_id: movieId,
        is_favorite: favorite,
        icon_button: favoriteButton(movieId, favorite),
    };
}
