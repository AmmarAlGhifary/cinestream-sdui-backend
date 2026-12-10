import { getAccount, setFavorite } from '../data/tmdb/accountRepository';
import { formatContentId, type ContentId } from '../http/params';
import type { SchemaVersion } from '../http/schemaNegotiation';
import { logger } from '../logging/logger';
import { favoriteButton } from '../screens/shared';
import { favoriteHeart } from '../screens/v2/favoriteHeart';

/** The v2 answer: the app replaces the heart on screen with the node of the same id. */
function patchHeart(movieId: string, favorite: boolean) {
    const node = favoriteHeart(movieId, favorite);
    return { patch: [{ id: node.id!, node }] };
}

/**
 * Add the movie or show to, or remove it from, the signed-in user's favorites.
 * The response writes the id exactly as the client sent it (`550`, `tv_1399`),
 * because the client matches the toolbar button on that string.
 */
export async function setContentFavorite(
    sessionId: string,
    content: ContentId,
    favorite: boolean,
    schema: SchemaVersion = 1,
) {
    const account = await getAccount(sessionId);
    await setFavorite(account.id, sessionId, content, favorite);

    const movieId = formatContentId(content);
    logger.info(`Set favorite for ${content.kind === "tv" ? "show" : "movie"} ${content.id}`, { favorite });
    return {
        movie_id: movieId,
        is_favorite: favorite,
        ...(schema === 2 ? patchHeart(movieId, favorite) : { icon_button: favoriteButton(movieId, favorite) }),
    };
}
