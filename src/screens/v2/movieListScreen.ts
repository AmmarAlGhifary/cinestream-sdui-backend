import type { TmdbMovie, TmdbTvShow } from '../../data/tmdb/dtos';
import { list, screen } from '../../sdui/blueprint/builders';
import type { BlueprintScreen } from '../../sdui/blueprint/types';
import { displayTitle, posterUrl, tvContentId } from '../shared';
import { appTopBar, type ListEntry, listItems } from './shared';

function toMovieEntry(movie: TmdbMovie): ListEntry {
    return {
        movieId: movie.id.toString(),
        title: displayTitle(movie),
        posterUrl: movie.poster_path ? posterUrl(movie.poster_path) : null,
        subtitle: `${movie.vote_average.toFixed(1)} | ${movie.release_date}`,
    };
}

/** The show opens the detail screen by its `tv_` id. */
function toTvEntry(show: TmdbTvShow): ListEntry {
    return {
        movieId: tvContentId(show.id),
        title: show.name,
        posterUrl: posterUrl(show.poster_path),
        subtitle: `${show.vote_average.toFixed(1)} | ${show.first_air_date || ""}`,
    };
}

/** The v1 app bar is a title only, so the top bar has no back button either. */
function listScreen(pageTitle: string, entries: ListEntry[]): BlueprintScreen {
    return screen(
        "movie_list_screen",
        list("movie_list", listItems("list_item", entries)),
        appTopBar("list", pageTitle),
    );
}

export function buildMovieListScreenV2(pageTitle: string, movies: TmdbMovie[]): BlueprintScreen {
    return listScreen(pageTitle, movies.map(toMovieEntry));
}

export function buildTvListScreenV2(pageTitle: string, shows: TmdbTvShow[]): BlueprintScreen {
    return listScreen(pageTitle, shows.map(toTvEntry));
}
