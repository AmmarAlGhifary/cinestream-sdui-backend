import type { TmdbMovie } from '../../data/tmdb/dtos';
import { column, list, screen } from '../../sdui/blueprint/builders';
import type { BlueprintScreen } from '../../sdui/blueprint/types';
import { displayTitle, posterUrl } from '../shared';
import { type ListEntry, listItems } from './shared';

function toSearchResult(movie: TmdbMovie): ListEntry {
    return {
        movieId: movie.id.toString(),
        title: displayTitle(movie),
        posterUrl: movie.poster_path ? posterUrl(movie.poster_path) : null,
        subtitle: `⭐ ${movie.vote_average?.toFixed(1) || "N/A"} | 📅 ${movie.release_date || "Unknown"}`,
    };
}

/** Shown before the user has typed a query. No top bar: the app draws its own search field. */
export function buildEmptySearchScreenV2(): BlueprintScreen {
    return screen("search_screen", column("search_empty", []));
}

export function buildSearchScreenV2(movies: TmdbMovie[]): BlueprintScreen {
    return screen("search_screen", list("search_results", listItems("search_item", movies.map(toSearchResult))));
}
