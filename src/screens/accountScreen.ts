import { GRAVATAR_BASE_URL, TMDB_IMAGE_BASE_URL, TMDB_IMAGE_SIZES } from '../config/tmdb';
import type { TmdbAccount, TmdbFavorite } from '../data/tmdb/dtos';
import {
    backAppBar,
    column,
    favoriteCard,
    movieCarousel,
    navigate,
    profileHeader,
    screen,
    sectionHeader,
    text,
} from '../sdui/builders';
import type { ColumnChild, FavoriteCard, Screen } from '../sdui/models';
import { posterUrl, tvContentId } from './shared';

export interface AccountContent {
    account: TmdbAccount;
    movies: TmdbFavorite[];
    tvShows: TmdbFavorite[];
}

/** The TMDB picture, else the Gravatar one, else none. */
function avatarUrl({ avatar }: TmdbAccount): string | null {
    const path = avatar?.tmdb?.avatar_path;
    if (path) {
        return `${TMDB_IMAGE_BASE_URL}/${TMDB_IMAGE_SIZES.avatar}${path}`;
    }
    const hash = avatar?.gravatar?.hash;
    // `d=404`: no placeholder picture when Gravatar has none.
    return hash ? `${GRAVATAR_BASE_URL}/${encodeURIComponent(hash)}?s=256&d=404` : null;
}

/** Unlike other screens, a missing poster is `null` rather than a broken URL. */
function optionalPosterUrl(path: string | null | undefined): string | null {
    return path ? posterUrl(path) : null;
}

function movieFavorite(movie: TmdbFavorite): FavoriteCard {
    const id = movie.id.toString();
    return favoriteCard(
        id,
        optionalPosterUrl(movie.poster_path),
        movie.title || movie.name || "",
        navigate("movie_detail_screen", { movie_id: id }),
    );
}

/** Opens the TV detail screen, by the show's `tv_` id. */
function tvFavorite(show: TmdbFavorite): FavoriteCard {
    const id = tvContentId(show.id);
    return favoriteCard(
        id,
        optionalPosterUrl(show.poster_path),
        show.name || "",
        navigate("movie_detail_screen", { movie_id: id }),
    );
}

function favorites(carouselId: string, cards: FavoriteCard[], emptyText: string): ColumnChild {
    return cards.length > 0 ? movieCarousel(carouselId, cards) : text(emptyText);
}

export function buildAccountScreen({ account, movies, tvShows }: AccountContent): Screen {
    return screen(
        "account_screen",
        column([
            profileHeader(avatarUrl(account), account.username),
            sectionHeader("Favorite movies"),
            favorites("favorite_movies_carousel", movies.map(movieFavorite), "No favorite movies yet"),
            sectionHeader("Favorite TV shows"),
            favorites("favorite_tv_carousel", tvShows.map(tvFavorite), "No favorite TV shows yet"),
        ]),
        backAppBar("Account"),
    );
}
