import { AppError } from '../errors/appError';

/** TMDB movie ids are positive integers. */
const MOVIE_ID = /^[1-9][0-9]{0,9}$/;

/** Whether `value` is written as a TMDB movie id. */
export function isMovieId(value: string): boolean {
    return MOVIE_ID.test(value);
}

/** The prefix that marks a TV show where a movie id is expected. */
const TV_PREFIX = "tv_";

/** A movie or a TV show. `id` is its TMDB id, as digits, without any prefix. */
export interface ContentId {
    kind: "movie" | "tv";
    id: string;
}

/** How a client writes the id: `550` for a movie, `tv_1399` for a TV show. */
export function formatContentId({ kind, id }: ContentId): string {
    return kind === "tv" ? `${TV_PREFIX}${id}` : id;
}

const MAX_QUERY_LENGTH = 200;

/** TMDB request tokens are 40 characters; this leaves room without being open-ended. */
const MAX_REQUEST_TOKEN_LENGTH = 256;

/**
 * Validate the `movie_id` query value before it reaches a TMDB path.
 * An absent or empty value is "missing"; anything else that is not a single
 * positive integer, including a repeated parameter (an array), is "invalid".
 */
export function parseMovieId(value: string | string[] | undefined): string {
    if (!value) {
        throw new AppError("MISSING_PARAMETER", { detail: "Missing movie_id parameter" });
    }
    if (typeof value !== "string" || !isMovieId(value)) {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid movie_id parameter" });
    }
    return value;
}

/**
 * Validate the `movie_id` query value of a screen that also shows TV shows:
 * the digits of `parseMovieId`, with the exact lowercase prefix `tv_` for a
 * show. Missing and invalid values are told apart as in `parseMovieId`.
 */
export function parseContentId(value: string | string[] | undefined): ContentId {
    if (!value) {
        throw new AppError("MISSING_PARAMETER", { detail: "Missing movie_id parameter" });
    }
    if (typeof value === "string") {
        const isTv = value.startsWith(TV_PREFIX);
        const digits = isTv ? value.slice(TV_PREFIX.length) : value;
        if (isMovieId(digits)) {
            return { kind: isTv ? "tv" : "movie", id: digits };
        }
    }
    throw new AppError("INVALID_PARAMETER", { detail: "Invalid movie_id parameter" });
}

/**
 * Validate the search `query` value. Resolves to `undefined` when there is
 * nothing to search for; the length limit counts characters (code points).
 */
export function parseSearchQuery(value: string | string[] | undefined): string | undefined {
    if (!value) {
        return undefined;
    }
    if (typeof value !== "string" || [...value].length > MAX_QUERY_LENGTH) {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid search query parameter" });
    }
    return value;
}

/** Validate `movie_id` from a JSON body, where it must be a string as in the query. */
export function parseBodyMovieId(value: unknown): string {
    if (value === undefined || value === null) {
        return parseMovieId(undefined);
    }
    if (typeof value !== "string") {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid movie_id parameter" });
    }
    return parseMovieId(value);
}

/** Validate `movie_id` from a JSON body like `parseContentId`, where it must be a string. */
export function parseBodyContentId(value: unknown): ContentId {
    if (value === undefined || value === null) {
        return parseContentId(undefined);
    }
    if (typeof value !== "string") {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid movie_id parameter" });
    }
    return parseContentId(value);
}

/** Validate the `favorite` body value: a JSON boolean, nothing that merely looks like one. */
export function parseFavorite(value: unknown): boolean {
    if (value === undefined || value === null) {
        throw new AppError("MISSING_PARAMETER", { detail: "Missing favorite parameter" });
    }
    if (typeof value !== "boolean") {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid favorite parameter" });
    }
    return value;
}

export function parseRequestToken(value: unknown): string {
    if (value === undefined || value === null || value === "") {
        throw new AppError("MISSING_PARAMETER", { detail: "Missing request_token parameter" });
    }
    if (typeof value !== "string" || value.length > MAX_REQUEST_TOKEN_LENGTH) {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid request_token parameter" });
    }
    return value;
}

/** Only presence and type are checked here; the use case verifies the value. */
export function parseSignInSecret(value: unknown): string {
    if (value === undefined || value === null || value === "") {
        throw new AppError("MISSING_PARAMETER", { detail: "Missing sign_in_secret parameter" });
    }
    if (typeof value !== "string") {
        throw new AppError("INVALID_PARAMETER", { detail: "Invalid sign_in_secret parameter" });
    }
    return value;
}
