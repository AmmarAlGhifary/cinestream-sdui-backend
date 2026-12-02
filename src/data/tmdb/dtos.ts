/**
 * The TMDB response fields this service reads. These describe what TMDB normally
 * sends; responses are not validated at runtime.
 */
export interface TmdbMovie {
    id: number;
    title: string;
    /** Used as a fallback when `title` is empty. */
    name?: string;
    overview: string;
    poster_path: string | null;
    backdrop_path: string | null;
    vote_average: number;
    release_date: string;
}

export interface TmdbMovieDetail extends TmdbMovie {
    runtime: number | null;
}

export interface TmdbMoviePage {
    results: TmdbMovie[];
}

/** A TV show from a TMDB list: it has a `name` where a movie has a `title`. */
export interface TmdbTvShow {
    id: number;
    name: string;
    poster_path: string | null;
    first_air_date: string;
    vote_average: number;
}

export interface TmdbTvDetail extends TmdbTvShow {
    overview: string;
    backdrop_path: string | null;
    number_of_seasons: number;
}

export interface TmdbRequestToken {
    request_token: string;
    /** For example `2016-08-26 17:04:39 UTC`. */
    expires_at: string;
}

export interface TmdbSession {
    session_id: string;
}

export interface TmdbAccount {
    id: number;
    username: string;
    avatar?: {
        gravatar?: { hash?: string | null };
        tmdb?: { avatar_path?: string | null };
    };
}

/** A favorite movie or TV show. Movies have a `title`, TV shows a `name`. */
export interface TmdbFavorite {
    id: number;
    title?: string;
    name?: string;
    poster_path?: string | null;
}

export interface TmdbFavoritePage {
    results: TmdbFavorite[];
}

export interface TmdbAccountStates {
    favorite: boolean;
}
