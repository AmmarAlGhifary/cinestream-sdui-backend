import type { TmdbTvDetail, TmdbTvShow } from '../data/tmdb/dtos';
import {
    appBar,
    column,
    featuredHeroDetail,
    iconButton,
    movieCarousel,
    navigate,
    screen,
    sectionHeader,
    sectionHeaderDetail,
    share,
    text,
    textButton,
} from '../sdui/builders';
import type { ColumnChild, Screen } from '../sdui/models';
import { APP_TITLE, backdropUrl, favoriteButton, toTvCard } from './shared';

function seasons(count: number): string {
    return count === 1 ? "1 season" : `${count} seasons`;
}

/** Nothing at all when there are no shows, not even the header. */
function similarSection(contentId: string, similar: TmdbTvShow[]): ColumnChild[] {
    return similar.length > 0
        ? [
            sectionHeader(
                "Similar Shows",
                textButton("See All", navigate("movie_list_screen", { list_type: "similar", movie_id: contentId })),
            ),
            movieCarousel("similar_carousel", similar.map(toTvCard)),
        ]
        : [];
}

/**
 * The movie detail layout for a TV show.
 *
 * @param contentId the show's `tv_` id, which is echoed into actions.
 * @param similar shows that all have a poster.
 * @param isFavorite whether the signed-in user saved this show; false when signed out.
 */
export function buildTvDetailScreen(
    contentId: string,
    show: TmdbTvDetail,
    similar: TmdbTvShow[],
    isFavorite: boolean,
): Screen {
    return screen(
        "movie_detail_screen",
        column([
            featuredHeroDetail({
                image_url: backdropUrl(show.backdrop_path),
                title: sectionHeader(show.name),
                description1: text(`⭐ ${show.vote_average.toFixed(1)}/10`),
                description2: text(show.first_air_date || ""),
                description3: text(seasons(show.number_of_seasons)),
            }),
            sectionHeaderDetail("Overview"),
            text(show.overview),
            ...similarSection(contentId, similar),
        ]),
        appBar(APP_TITLE, [
            favoriteButton(contentId, isFavorite),
            iconButton("share", share(`Check out ${show.name} on CineStream!`)),
        ]),
    );
}
