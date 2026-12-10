import { apiCall, iconButton } from '../../sdui/blueprint/builders';
import type { IconButtonComponent } from '../../sdui/blueprint/types';

/**
 * The favorite toggle. The detail screen and the toggle's patch response both
 * build it here, so the patch replaces the heart by the same id.
 *
 * @param movieId the id the client sent, `tv_` included.
 */
export function favoriteHeart(movieId: string, isFavorite: boolean): IconButtonComponent {
    return iconButton(
        `favorite_${movieId}`,
        isFavorite ? "favorite" : "favorite_border",
        isFavorite ? "Remove from favorites" : "Add to favorites",
        apiCall("POST", "api/favorite", { movie_id: movieId, favorite: !isFavorite }),
    );
}
