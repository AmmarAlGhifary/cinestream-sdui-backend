import type { TmdbMovie, TmdbTvShow } from '../../data/tmdb/dtos';
import { button, column, iconButton, navigate, row, screen } from '../../sdui/blueprint/builders';
import type { BlueprintComponent, BlueprintScreen } from '../../sdui/blueprint/types';
import { APP_TITLE, displayTitle, posterUrl, tvContentId } from '../shared';
import { appTopBar, type CardEntry, hero, heroDescription, posterCarousel, sectionHeader } from './shared';

export interface HomeContent {
    hero: TmdbMovie;
    trending: TmdbMovie[];
    upcoming: TmdbMovie[];
    /** Every show needs a `poster_path`: there is no placeholder for a missing one. */
    tvShows: TmdbTvShow[];
}

function toMovieEntry(movie: TmdbMovie): CardEntry {
    return {
        movieId: movie.id.toString(),
        title: displayTitle(movie),
        posterUrl: movie.poster_path ? posterUrl(movie.poster_path) : null,
    };
}

function toTvEntry(show: TmdbTvShow): CardEntry {
    return { movieId: tvContentId(show.id), title: show.name, posterUrl: posterUrl(show.poster_path) };
}

function featured(movie: TmdbMovie): BlueprintComponent {
    return hero(movie.backdrop_path ?? null, displayTitle(movie), [
        heroDescription("hero_description", movie.overview!),
        row("hero_buttons", [
            button("hero_view_details", "View Details", navigate("movie_detail_screen", { movie_id: movie.id.toString() }), {
                modifier: { text_color: "@on_background" },
            }),
        ], { modifier: { padding: { top: 16 } } }),
    ]);
}

/** A header and its carousel. Card ids carry the row, as a title can be in two rows. */
function section(prefix: string, title: string, entries: CardEntry[], listType?: "trending" | "upcoming"): BlueprintComponent[] {
    const seeAll = listType && navigate("movie_list_screen", { list_type: listType });
    return [sectionHeader(prefix, title, seeAll), posterCarousel(`${prefix}_carousel`, prefix, entries)];
}

export function buildHomeScreenV2({ hero: first, trending, upcoming, tvShows }: HomeContent): BlueprintScreen {
    return screen(
        "home",
        column("home", [
            featured(first),
            ...section("trending", "This Week!", trending.map(toMovieEntry), "trending"),
            ...section("upcoming", "Coming Soon", upcoming.map(toMovieEntry), "upcoming"),
            // Nothing at all when there are no shows, not even the header.
            ...(tvShows.length > 0 ? section("tv", "Latest TV Shows", tvShows.map(toTvEntry)) : []),
        ], { scrollable: true }),
        appTopBar("home", APP_TITLE, {
            actions: [iconButton("home_search", "search", "Search", navigate("search_screen"))],
        }),
    );
}
