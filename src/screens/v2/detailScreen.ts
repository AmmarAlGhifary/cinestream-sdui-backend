import type { TmdbMovie, TmdbMovieDetail, TmdbTvDetail, TmdbTvShow } from '../../data/tmdb/dtos';
import { column, iconButton, navigate, screen, text } from '../../sdui/blueprint/builders';
import type { BlueprintComponent, BlueprintScreen } from '../../sdui/blueprint/types';
import type { ShareAction } from '../../sdui/models';
import { share } from '../../sdui/builders';
import { APP_TITLE, displayTitle, posterUrl, tvContentId } from '../shared';
import { favoriteHeart } from './favoriteHeart';
import { appTopBar, type CardEntry, hero, heroDescription, posterCarousel, sectionHeader } from './shared';

/** `share_action` is CineStream's own action, which the app registers. */
export type DetailScreenV2 = BlueprintScreen<never, ShareAction>;

type Node = BlueprintComponent<never, ShareAction>;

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

function similarSection({ movieId, similarTitle, similar }: DetailContent): Node[] {
    if (similar === null) {
        return [];
    }
    return [
        sectionHeader("similar", similarTitle, navigate("movie_list_screen", { list_type: "similar", movie_id: movieId })),
        posterCarousel("similar_carousel", "similar", similar),
    ];
}

function detailScreen(content: DetailContent): DetailScreenV2 {
    const { movieId, title, overview, isFavorite } = content;
    const shareButton = iconButton<ShareAction>("share", "share", "Share", share(`Check out ${title} on CineStream!`));

    return screen(
        "movie_detail_screen",
        column<ShareAction>("detail", [
            hero(
                content.backdropPath,
                title,
                content.facts.map((fact, index) => heroDescription(`hero_fact_${index + 1}`, fact)),
            ),
            text("overview_title", "Overview", {
                style: "body",
                modifier: { font_size: 16, text_color: "@on_background", padding: { top: 5, start: 10 } },
            }),
            text("overview", overview, { modifier: { padding: { horizontal: 16 } } }),
            ...similarSection(content),
        ], { scrollable: true }),
        appTopBar<ShareAction>("detail", APP_TITLE, {
            brand: true,
            actions: [favoriteHeart(movieId, isFavorite), shareButton],
        }),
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
