import type { TmdbMovie } from '../../data/tmdb/dtos';
import { card, column, image, list, navigate, row, screen, spacer, text } from '../../sdui/blueprint/builders';
import type { BlueprintScreen } from '../../sdui/blueprint/types';
import { displayTitle, posterUrl } from '../shared';

const POSTER_WIDTH = 80;
const POSTER_HEIGHT = 120;
const POSTER_COLOR = "@surface_container_high";

/** Up to two initials, for a poster TMDB does not have. */
function initials(title: string): string {
    const letters = title.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => Array.from(word)[0]);
    return letters.join("").toUpperCase() || "?";
}

/**
 * One node id per result. TMDB can return a movie twice, and ids must be
 * unique on a screen, so repeats get `_2`, `_3` and so on.
 */
function itemIds(movies: TmdbMovie[]): string[] {
    const seen = new Map<number, number>();
    return movies.map(({ id }) => {
        const count = (seen.get(id) ?? 0) + 1;
        seen.set(id, count);
        return count === 1 ? `search_item_${id}` : `search_item_${id}_${count}`;
    });
}

function searchResult(movie: TmdbMovie, id: string) {
    const title = displayTitle(movie);
    const poster = movie.poster_path ? posterUrl(movie.poster_path) : null;

    return card(
        id,
        navigate("movie_detail_screen", { movie_id: movie.id.toString() }),
        [
            row(`${id}_row`, [
                image(`${id}_poster`, poster, {
                    content_description: title,
                    scale: "crop",
                    modifier: {
                        width: { type: "exact", value: POSTER_WIDTH },
                        height: { type: "exact", value: POSTER_HEIGHT },
                        corner_radius: 8,
                    },
                    ...(poster === null && { fallback: { text: initials(title), color: POSTER_COLOR } }),
                }),
                column(
                    `${id}_text`,
                    [
                        text(`${id}_title`, title, { style: "title", max_lines: 2 }),
                        spacer(`${id}_gap`, 4),
                        text(
                            `${id}_subtitle`,
                            `⭐ ${movie.vote_average?.toFixed(1) || "N/A"} | 📅 ${movie.release_date || "Unknown"}`,
                            { modifier: { text_color: "@on_surface_variant" } },
                        ),
                    ],
                    { modifier: { weight: 1, padding: { start: 12 } } },
                ),
            ]),
        ],
        { modifier: { padding: { horizontal: 16, vertical: 8 } } },
    );
}

/** Shown before the user has typed a query. No top bar: the app draws its own search field. */
export function buildEmptySearchScreenV2(): BlueprintScreen {
    return screen("search_screen", column("search_empty", []));
}

export function buildSearchScreenV2(movies: TmdbMovie[]): BlueprintScreen {
    const ids = itemIds(movies);
    return screen("search_screen", list("search_results", movies.map((movie, index) => searchResult(movie, ids[index]))));
}
