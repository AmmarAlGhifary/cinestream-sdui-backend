/** Input validation for `GET /api/v1/playback/:mediaId`. */
import { AppError } from '../errors/appError';
import { isMovieId } from '../http/params';
import type { Lang, Network } from './types';

const MEDIA_ID_PREFIX = "tmdb_";

const NETWORKS: readonly Network[] = ["wifi", "cellular"];
const LANGS: readonly Lang[] = ["en", "id"];

/**
 * Validate the `mediaId` path value, a TMDB movie id with or without the
 * `tmdb_` prefix. Anything else, including an absent value or an array, is
 * `INVALID_MEDIA_ID`.
 */
export function parseMediaId(value: string | string[] | undefined): { mediaId: string; numericId: number } {
    if (typeof value === "string") {
        const digits = value.startsWith(MEDIA_ID_PREFIX) ? value.slice(MEDIA_ID_PREFIX.length) : value;
        if (isMovieId(digits)) {
            return { mediaId: `${MEDIA_ID_PREFIX}${digits}`, numericId: Number(digits) };
        }
    }
    throw new AppError("INVALID_MEDIA_ID", { detail: "Invalid mediaId parameter" });
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
    return allowed.find((candidate) => candidate === value) ?? fallback;
}

/** An unknown `network` is not an error: it falls back to `wifi`. */
export function parseNetwork(value: string | string[] | undefined): Network {
    return oneOf(NETWORKS, value, "wifi");
}

/** An unknown `lang` is not an error: it falls back to `en`. */
export function parseLang(value: string | string[] | undefined): Lang {
    return oneOf(LANGS, value, "en");
}
