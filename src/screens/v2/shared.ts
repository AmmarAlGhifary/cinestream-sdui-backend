/** The pieces the v2 screens share. */
import { card, column, image, navigate, row, spacer, text } from '../../sdui/blueprint/builders';
import type { CardComponent } from '../../sdui/blueprint/types';

const POSTER_WIDTH = 80;
const POSTER_HEIGHT = 120;
const POSTER_COLOR = "@surface_container_high";

export interface ListEntry {
    /** The id the detail screen opens, `tv_` included. */
    movieId: string;
    title: string;
    posterUrl: string | null;
    subtitle: string;
}

/** Up to two initials, for a poster TMDB does not have. */
function initials(title: string): string {
    const letters = title.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => Array.from(word)[0]);
    return letters.join("").toUpperCase() || "?";
}

/**
 * One node id per entry. TMDB can return a title twice, and ids must be unique
 * on a screen, so repeats get `_2`, `_3` and so on.
 */
function entryIds(prefix: string, entries: ListEntry[]): string[] {
    const seen = new Map<string, number>();
    return entries.map(({ movieId }) => {
        const count = (seen.get(movieId) ?? 0) + 1;
        seen.set(movieId, count);
        return count === 1 ? `${prefix}_${movieId}` : `${prefix}_${movieId}_${count}`;
    });
}

/** A row of a vertical list: the poster beside the title and subtitle, opening the detail screen. */
function listItem(id: string, { movieId, title, posterUrl, subtitle }: ListEntry): CardComponent {
    return card(
        id,
        navigate("movie_detail_screen", { movie_id: movieId }),
        [
            row(`${id}_row`, [
                image(`${id}_poster`, posterUrl, {
                    content_description: title,
                    scale: "crop",
                    modifier: {
                        width: { type: "exact", value: POSTER_WIDTH },
                        height: { type: "exact", value: POSTER_HEIGHT },
                        corner_radius: 8,
                    },
                    ...(posterUrl === null && { fallback: { text: initials(title), color: POSTER_COLOR } }),
                }),
                column(
                    `${id}_text`,
                    [
                        text(`${id}_title`, title, { style: "title", max_lines: 2 }),
                        spacer(`${id}_gap`, 4),
                        text(`${id}_subtitle`, subtitle, { modifier: { text_color: "@on_surface_variant" } }),
                    ],
                    { modifier: { weight: 1, padding: { start: 12 } } },
                ),
            ]),
        ],
        { modifier: { padding: { horizontal: 16, vertical: 8 } } },
    );
}

export function listItems(prefix: string, entries: ListEntry[]): CardComponent[] {
    const ids = entryIds(prefix, entries);
    return entries.map((entry, index) => listItem(ids[index], entry));
}
