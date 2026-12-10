import type { TmdbMovie, TmdbMovieDetail, TmdbTvDetail, TmdbTvShow } from '../../data/tmdb/dtos';
import { box, button, column, gradient, iconButton, image, navigate, row, screen, text } from '../../sdui/blueprint/builders';
import type { BlueprintComponent, BlueprintScreen } from '../../sdui/blueprint/types';
import type { ShareAction } from '../../sdui/models';
import { share } from '../../sdui/builders';
import { APP_TITLE, backdropUrl, displayTitle, posterUrl, tvContentId } from '../shared';
import { favoriteHeart } from './favoriteHeart';
import { appTopBar, type CardEntry, posterCarousel } from './shared';

/** `share_action` is CineStream's own action, which the app registers. */
export type DetailScreenV2 = BlueprintScreen<never, ShareAction>;

type Node = BlueprintComponent<never, ShareAction>;

/** TMDB backdrops are 16:9. */
const BACKDROP_RATIO = 1.778;

const SECTION_PADDING = { horizontal: 16, vertical: 8 };

interface DetailContent {
    /** The id the client asked for, `tv_` included. */
    movieId: string;
    title: string;
    backdropPath: string | null;
    facts: [string, string, string];
    overview: string;
    similarTitle: string;
    /** `null` leaves the whole section out. */
    similar: CardEntry[] | null;
    isFavorite: boolean;
}

function hero({ title, backdropPath, facts }: DetailContent): Node {
    return box("hero", [
        image("hero_image", backdropPath ? backdropUrl(backdropPath) : null, {
            content_description: title,
            scale: "crop",
            aspect_ratio: BACKDROP_RATIO,
            ...(!backdropPath && { fallback: { color: "@surface_container_high" } }),
            modifier: { width: { type: "fill" } },
        }),
        gradient("hero_scrim", {
            direction: "vertical",
            stops: [{ offset: 0, color: "@background", alpha: 0 }, { offset: 1, color: "@background", alpha: 1 }],
        }),
        column("hero_text", [
            text("hero_title", title, { style: "headline" }),
            ...facts.map((fact, index) => text(`hero_fact_${index + 1}`, fact, { style: "label" })),
        ], { modifier: { alignment: "bottom_start", padding: { all: 16 } } }),
    ], { modifier: { width: { type: "fill" } } });
}

function similarSection({ movieId, similarTitle, similar }: DetailContent): Node[] {
    if (similar === null) {
        return [];
    }
    return [
        row("similar_header", [
            text("similar_title", similarTitle, { style: "title", modifier: { weight: 1 } }),
            button(
                "similar_see_all",
                "See All",
                navigate("movie_list_screen", { list_type: "similar", movie_id: movieId }),
                { variant: "text" },
            ),
        ], { modifier: { width: { type: "fill" }, padding: SECTION_PADDING } }),
        posterCarousel("similar_carousel", "similar", similar),
    ];
}

function detailScreen(content: DetailContent): DetailScreenV2 {
    const { movieId, title, overview, isFavorite } = content;
    const shareButton = iconButton<ShareAction>("share", "share", "Share", share(`Check out ${title} on CineStream!`));

    return screen(
        "movie_detail_screen",
        column<ShareAction>("detail", [
            hero(content),
            text("overview_title", "Overview", { style: "title", modifier: { padding: SECTION_PADDING } }),
            text("overview", overview, { modifier: { padding: { horizontal: 16 } } }),
            ...similarSection(content),
        ], { scrollable: true }),
        appTopBar<ShareAction>("detail", APP_TITLE, { actions: [favoriteHeart(movieId, isFavorite), shareButton] }),
    );
}

export function buildMovieDetailScreenV2(
    movieId: string,
    movie: TmdbMovieDetail,
    similar: TmdbMovie[],
    isFavorite: boolean,
): DetailScreenV2 {
    return detailScreen({
        movieId,
        title: movie.title!,
        backdropPath: movie.backdrop_path ?? null,
        // The same strings as v1.
        facts: [`⭐ ${movie.vote_average.toFixed(1)}/10`, `${movie.release_date}`, `${movie.runtime} minutes`],
        overview: movie.overview!,
        similarTitle: "Similar Movies",
        similar: similar.map((other) => ({
            movieId: other.id.toString(),
            title: displayTitle(other),
            posterUrl: other.poster_path ? posterUrl(other.poster_path) : null,
        })),
        isFavorite,
    });
}

/** @param similar shows that all have a poster; none leaves the section out, as in v1. */
export function buildTvDetailScreenV2(
    contentId: string,
    show: TmdbTvDetail,
    similar: TmdbTvShow[],
    isFavorite: boolean,
): DetailScreenV2 {
    const seasons = show.number_of_seasons;
    return detailScreen({
        movieId: contentId,
        title: show.name,
        backdropPath: show.backdrop_path,
        facts: [
            `⭐ ${show.vote_average.toFixed(1)}/10`,
            show.first_air_date || "",
            seasons === 1 ? "1 season" : `${seasons} seasons`,
        ],
        overview: show.overview,
        similarTitle: "Similar Shows",
        similar: similar.length > 0
            ? similar.map((other) => ({ movieId: tvContentId(other.id), title: other.name, posterUrl: posterUrl(other.poster_path) }))
            : null,
        isFavorite,
    });
}
