import type { TmdbMovie, TmdbTvShow } from '../data/tmdb/dtos';
import {
    appBar,
    button,
    column,
    favoriteCard,
    featuredHero,
    iconButton,
    movieCarousel,
    navigate,
    screen,
    sectionHeader,
    text,
    textButton,
} from '../sdui/builders';
import type { ColumnChild, FavoriteCard, Screen } from '../sdui/models';
import { APP_TITLE, backdropUrl, displayTitle, posterUrl, toMovieCard } from './shared';

export interface HomeContent {
    hero: TmdbMovie;
    trending: TmdbMovie[];
    upcoming: TmdbMovie[];
    /** Every show needs a `poster_path`: the home screen has no placeholder for a missing one. */
    tvShows: TmdbTvShow[];
}

function seeAll(listType: "trending" | "upcoming") {
    return textButton("See All", navigate("movie_list_screen", { list_type: listType }));
}

/** No action: there is no TV detail screen, and a TV id is not a movie id. */
function toTvCard(show: TmdbTvShow): FavoriteCard {
    return favoriteCard(show.id.toString(), posterUrl(show.poster_path), show.name);
}

/** Nothing at all when there are no shows, not even the header. */
function tvSection(tvShows: TmdbTvShow[]): ColumnChild[] {
    return tvShows.length > 0
        ? [sectionHeader("Latest TV Shows"), movieCarousel("tv_carousel", tvShows.map(toTvCard))]
        : [];
}

export function buildHomeScreen({ hero, trending, upcoming, tvShows }: HomeContent): Screen {
    return screen(
        "home",
        column([
            featuredHero({
                image_url: backdropUrl(hero.backdrop_path),
                title: sectionHeader(displayTitle(hero)),
                description: text(hero.overview),
                buttons: [
                    button("View Details", navigate("movie_detail_screen", { movie_id: hero.id.toString() })),
                ],
            }),
            sectionHeader("This Week!", seeAll("trending")),
            movieCarousel("trending_carousel", trending.map(toMovieCard)),
            sectionHeader("Coming Soon", seeAll("upcoming")),
            movieCarousel("upcoming_carousel", upcoming.map(toMovieCard)),
            ...tvSection(tvShows),
        ]),
        appBar(APP_TITLE, [iconButton("search", navigate("search_screen"))]),
    );
}
