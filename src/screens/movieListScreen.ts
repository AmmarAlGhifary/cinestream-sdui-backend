import type { TmdbMovie, TmdbTvShow } from '../data/tmdb/dtos';
import { appBar, movieListItem, screen, verticalList } from '../sdui/builders';
import type { MovieListItem, Screen } from '../sdui/models';
import { displayTitle, posterUrl, tvContentId } from './shared';

function toListItem(movie: TmdbMovie): MovieListItem {
    return movieListItem(
        movie.id.toString(),
        posterUrl(movie.poster_path),
        displayTitle(movie),
        `${movie.vote_average.toFixed(1)} | ${movie.release_date}`,
    );
}

/** The show opens the detail screen by its `tv_` id. */
function toTvListItem(show: TmdbTvShow): MovieListItem {
    return movieListItem(
        tvContentId(show.id),
        posterUrl(show.poster_path),
        show.name,
        `${show.vote_average.toFixed(1)} | ${show.first_air_date || ""}`,
    );
}

export function buildMovieListScreen(pageTitle: string, movies: TmdbMovie[]): Screen {
    return screen(
        "movie_list_screen",
        verticalList("movie_list", movies.map(toListItem)),
        appBar(pageTitle),
    );
}

/** The list screen for TV shows, which all have a poster. */
export function buildTvListScreen(pageTitle: string, shows: TmdbTvShow[]): Screen {
    return screen(
        "movie_list_screen",
        verticalList("movie_list", shows.map(toTvListItem)),
        appBar(pageTitle),
    );
}
