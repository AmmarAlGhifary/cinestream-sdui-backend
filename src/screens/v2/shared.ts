/** The pieces the v2 screens share. */
import { button, card, column, iconButton, image, list, navigate, row, spacer, text, topBar } from '../../sdui/blueprint/builders';
import { backdropUrl } from '../shared';
import type { BlueprintColor, BlueprintComponent, BlueprintModifier, CardComponent, ImageComponent, ListComponent, NavigateAction, TopBarComponent } from '../../sdui/blueprint/types';

// The sizes of the v1 components in the app.
const ROW_POSTER_WIDTH = 100;
const ROW_POSTER_HEIGHT = 150;
const CARD_WIDTH = 130;
const CARD_POSTER_HEIGHT = 180;
const CORNER_RADIUS = 12;
const PLACEHOLDER_COLOR = "@surface_container_high";
const HERO_HEIGHT = 250;
const HERO_PLACEHOLDER_COLOR = "@surface_variant";
/** The v1 app's bold 22sp headings: Material's titleLarge size. */
const HEADING: BlueprintModifier = { font_size: 22, font_weight: 700, text_color: "@on_background" };
const HEADING_PADDING = { top: 5, start: 3 };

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
export function initialsFallback(name: string, color: BlueprintColor = PLACEHOLDER_COLOR): ImageComponent["fallback"] {
    return { text: initials(name), color };
}

/**
 * The app bar of every v2 screen: the page title, with `back` the button that
 * goes back, and the screen's own actions. `brand` is the heavier title of the
 * screens headed by the app's name.
 */
export function appTopBar<A extends { type: string } = never>(
    prefix: string,
    title: string,
    { back = false, brand = false, actions }: { back?: boolean; brand?: boolean; actions?: BlueprintComponent<never, A>[] } = {},
): TopBarComponent<never, A> {
    return topBar<A>(`${prefix}_top_bar`, {
        title: text(`${prefix}_title`, title, {
            style: "headline",
            ...(brand && { modifier: { font_weight: 700, text_color: "@on_background" } }),
        }),
        navigation_icon: back ? iconButton(`${prefix}_back`, "arrow_back", "Back", navigate("back")) : undefined,
        alignment: "start",
        actions,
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

function poster(id: string, { title, posterUrl }: CardEntry, modifier: BlueprintModifier): ImageComponent {
    return image(id, posterUrl, {
        content_description: title || undefined,
        scale: "crop",
        modifier,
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
                poster(`${id}_poster`, entry, {
                    width: { type: "exact", value: ROW_POSTER_WIDTH },
                    height: { type: "exact", value: ROW_POSTER_HEIGHT },
                    corner_radius: 8,
                }),
                column(
                    `${id}_text`,
                    [
                        text(`${id}_title`, title, { style: "title", max_lines: 2 }),
                        spacer(`${id}_gap`, 8),
                        text(`${id}_subtitle`, subtitle, { modifier: { text_color: "@on_surface_variant" } }),
                    ],
                    { modifier: { weight: 1, padding: { start: 16 } } },
                ),
            ]),
        ],
        { modifier: { corner_radius: CORNER_RADIUS, padding: { all: 8 } } },
    );
}

/** A vertical list of rows, one per entry. */
export function verticalList(id: string, prefix: string, entries: ListEntry[]): ListComponent {
    const ids = entryIds(prefix, entries);
    return list(id, entries.map((entry, index) => listItem(ids[index], entry)), {
        spacing: 12,
        content_padding: { all: 16 },
    });
}

/** A card of a horizontal list: the poster above the title, opening the detail screen. */
function posterCard(id: string, entry: CardEntry): CardComponent {
    return card(
        id,
        navigate("movie_detail_screen", { movie_id: entry.movieId }),
        [
            column(`${id}_column`, [
                // No radius of its own: the card's corner clips the top.
                poster(`${id}_poster`, entry, {
                    width: { type: "fill" },
                    height: { type: "exact", value: CARD_POSTER_HEIGHT },
                }),
                text(`${id}_title`, entry.title, {
                    style: "body",
                    max_lines: 2,
                    modifier: { font_weight: 600, padding: { horizontal: 8, vertical: 12 } },
                }),
            ]),
        ],
        {
            modifier: {
                width: { type: "exact", value: CARD_WIDTH },
                corner_radius: CORNER_RADIUS,
                background_color: "@surface_variant",
            },
        },
    );
}

/** A horizontal list of poster cards, inset from the screen edges. */
export function posterCarousel(id: string, prefix: string, entries: CardEntry[]): ListComponent {
    const ids = entryIds(prefix, entries);
    return list(id, entries.map((entry, index) => posterCard(ids[index], entry)), {
        orientation: "horizontal",
        spacing: 16,
        content_padding: { start: 12, end: 12 },
    });
}

/** The backdrop, then the title and the screen's own `details` under it. */
export function hero(backdropPath: string | null, title: string, details: BlueprintComponent[]): BlueprintComponent {
    return column("hero", [
        image("hero_image", backdropPath ? backdropUrl(backdropPath) : null, {
            content_description: title,
            scale: "crop",
            placeholder_color: HERO_PLACEHOLDER_COLOR,
            ...(!backdropPath && { fallback: { color: HERO_PLACEHOLDER_COLOR } }),
            modifier: { width: { type: "fill" }, height: { type: "exact", value: HERO_HEIGHT } },
        }),
        column(
            "hero_text",
            [
                text("hero_title", title, { style: "title", modifier: { ...HEADING, padding: HEADING_PADDING } }),
                spacer("hero_gap", 5),
                ...details,
            ],
            { modifier: { padding: { all: 10 } } },
        ),
    ], { modifier: { width: { type: "fill" } } });
}

/** A line under the hero title, shown in full. */
export function heroDescription(id: string, content: string): BlueprintComponent {
    return text(id, content, { style: "body", modifier: { text_color: "@on_background" } });
}

/** A section title and, with `seeAll`, the button that opens the whole list. */
export function sectionHeader(prefix: string, title: string, seeAll?: NavigateAction): BlueprintComponent {
    const children: BlueprintComponent[] = [
        text(`${prefix}_title`, title, {
            style: "title",
            modifier: { ...HEADING, weight: 1, alignment: "center", padding: HEADING_PADDING },
        }),
    ];
    if (seeAll) {
        children.push(button(`${prefix}_see_all`, "See All", seeAll, {
            variant: "text",
            modifier: { alignment: "center", text_color: "@secondary" },
        }));
    }
    return row(`${prefix}_header`, children, { modifier: { width: { type: "fill" } } });
}
