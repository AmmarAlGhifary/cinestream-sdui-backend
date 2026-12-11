import { GRAVATAR_BASE_URL, TMDB_IMAGE_BASE_URL, TMDB_IMAGE_SIZES } from '../../config/tmdb';
import type { TmdbAccount, TmdbFavorite } from '../../data/tmdb/dtos';
import { column, image, screen, spacer, text } from '../../sdui/blueprint/builders';
import type { BlueprintComponent, BlueprintScreen } from '../../sdui/blueprint/types';
import { posterUrl, tvContentId } from '../shared';
import { appTopBar, type CardEntry, initialsFallback, posterCarousel, sectionHeader } from './shared';

const AVATAR_SIZE = 96;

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
    // `d=404`: Gravatar has no placeholder picture, so the fallback shows.
    return hash ? `${GRAVATAR_BASE_URL}/${encodeURIComponent(hash)}?s=256&d=404` : null;
}

function profile(account: TmdbAccount): BlueprintComponent {
    return column("profile", [
        image("profile_avatar", avatarUrl(account), {
            content_description: account.username,
            scale: "crop",
            shape: "circle",
            // Also set with a url: a Gravatar one can turn out to have no picture.
            fallback: initialsFallback(account.username, "@primary"),
            modifier: {
                width: { type: "exact", value: AVATAR_SIZE },
                height: { type: "exact", value: AVATAR_SIZE },
                alignment: "center",
            },
        }),
        spacer("profile_gap", 12),
        text("profile_username", account.username, { style: "title", modifier: { alignment: "center" } }),
    ], { modifier: { width: { type: "fill" }, padding: { all: 16 } } });
}

function toEntry(movieId: string, favorite: TmdbFavorite, title: string): CardEntry {
    return { movieId, title, posterUrl: favorite.poster_path ? posterUrl(favorite.poster_path) : null };
}

/** A header, then the carousel or the text that says there is nothing in it. */
function section(prefix: string, header: string, entries: CardEntry[], emptyText: string): BlueprintComponent[] {
    const padding = { horizontal: 16, vertical: 8 };
    return [
        sectionHeader(prefix, header),
        entries.length > 0
            ? posterCarousel(`${prefix}_carousel`, prefix, entries)
            : text(`${prefix}_empty`, emptyText, { modifier: { padding, text_color: "@on_surface_variant" } }),
    ];
}

export function buildAccountScreenV2({ account, movies, tvShows }: AccountContent): BlueprintScreen {
    return screen(
        "account_screen",
        column("account", [
            profile(account),
            ...section(
                "favorite_movie",
                "Favorite movies",
                movies.map((movie) => toEntry(movie.id.toString(), movie, movie.title || movie.name || "")),
                "No favorite movies yet",
            ),
            ...section(
                "favorite_tv",
                "Favorite TV shows",
                tvShows.map((show) => toEntry(tvContentId(show.id), show, show.name || "")),
                "No favorite TV shows yet",
            ),
        ], { scrollable: true }),
        appTopBar("account", "Account", { back: true }),
    );
}
