/** The pieces the v2 screens share. */
import { card, column, iconButton, image, list, navigate, row, spacer, text, topBar } from '../../sdui/blueprint/builders';
import type { CardComponent, ImageComponent, ListComponent, TopBarComponent } from '../../sdui/blueprint/types';

const POSTER_WIDTH = 80;
const POSTER_HEIGHT = 120;
const PLACEHOLDER_COLOR = "@surface_container_high";
const CARD_WIDTH = 120;
const CARD_HEIGHT = 180;

export interface CardEntry {
    /** The id the detail screen opens, `tv_` included. */
    movieId: string;
    title: string;
    posterUrl: string | null;
}

export interface ListEntry extends CardEntry {
    subtitle: string;
}

/** Up to two initials, for a picture TMDB does not have. */
export function initials(title: string): string {
    const letters = title.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => Array.from(word)[0]);
    return letters.join("").toUpperCase() || "?";
}

/** What an image shows without a picture. */
export function initialsFallback(name: string): ImageComponent["fallback"] {
    return { text: initials(name), color: PLACEHOLDER_COLOR };
}

/**
 * The app bar of every v2 screen: the page title and, with `back`, the button
 * that goes back.
 */
export function appTopBar(prefix: string, title: string, { back = false } = {}): TopBarComponent {
    return topBar(`${prefix}_top_bar`, {
        title: text(`${prefix}_title`, title, { style: "headline" }),
        navigation_icon: back ? iconButton(`${prefix}_back`, "arrow_back", "Back", navigate("back")) : undefined,
        alignment: "start",
    });
}

/**
 * One node id per entry. TMDB can return a title twice, and ids must be unique
 * on a screen, so repeats get `_2`, `_3` and so on.
 */
function entryIds(prefix: string, entries: { movieId: string }[]): string[] {
    const seen = new Map<string, number>();
    return entries.map(({ movieId }) => {
        const count = (seen.get(movieId) ?? 0) + 1;
        seen.set(movieId, count);
        return count === 1 ? `${prefix}_${movieId}` : `${prefix}_${movieId}_${count}`;
    });
}

function poster(id: string, { title, posterUrl }: CardEntry, width: number, height: number): ImageComponent {
    return image(id, posterUrl, {
        content_description: title || undefined,
        scale: "crop",
        modifier: { width: { type: "exact", value: width }, height: { type: "exact", value: height }, corner_radius: 8 },
        ...(posterUrl === null && { fallback: initialsFallback(title) }),
    });
}

/** A row of a vertical list: the poster beside the title and subtitle, opening the detail screen. */
function listItem(id: string, entry: ListEntry): CardComponent {
    const { movieId, title, subtitle } = entry;

    return card(
        id,
        navigate("movie_detail_screen", { movie_id: movieId }),
        [
            row(`${id}_row`, [
                poster(`${id}_poster`, entry, POSTER_WIDTH, POSTER_HEIGHT),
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

/** A card of a horizontal list: the poster above the title, opening the detail screen. */
function posterCard(id: string, entry: CardEntry): CardComponent {
    return card(
        id,
        navigate("movie_detail_screen", { movie_id: entry.movieId }),
        [
            column(`${id}_column`, [
                poster(`${id}_poster`, entry, CARD_WIDTH, CARD_HEIGHT),
                spacer(`${id}_gap`, 4),
                text(`${id}_title`, entry.title, { style: "label", max_lines: 2 }),
            ]),
        ],
        { modifier: { width: { type: "exact", value: CARD_WIDTH } } },
    );
}

/** A horizontal list of poster cards, inset from the screen edges. */
export function posterCarousel(id: string, prefix: string, entries: CardEntry[]): ListComponent {
    const ids = entryIds(prefix, entries);
    return list(id, entries.map((entry, index) => posterCard(ids[index], entry)), {
        orientation: "horizontal",
        spacing: 12,
        content_padding: { horizontal: 16 },
    });
}
