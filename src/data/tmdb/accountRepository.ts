/**
 * TMDB calls that sign a user in and act on their account. The session id is
 * sent only as TMDB documents it: the `session_id` query parameter, or the
 * request body when deleting the session.
 */
import type { AxiosError } from 'axios';
import { AppError, type ErrorCode } from '../../errors/appError';
import { tmdbGet, tmdbRequest } from './client';
import type {
    TmdbAccount,
    TmdbAccountStates,
    TmdbFavorite,
    TmdbFavoritePage,
    TmdbRequestToken,
    TmdbSession,
} from './dtos';
import { endpoint, forMovie } from './repository';
import type { ContentId } from '../../http/params';

/** TMDB `status_code`s for an account that is disabled (31), unverified (32) or suspended (45). */
const USER_BLOCKED = [31, 32, 45];

/**
 * TMDB `status_code`s that reject the user's session: 3 and 14 authentication
 * failed, 17 session denied, 37 session not found. A rejected API key (7, or 10
 * when suspended) is deliberately absent and stays `SERVICE_MISCONFIGURED`.
 */
const SESSION_REJECTED = [3, 14, 17, 37];

/**
 * TMDB `status_code`s that reject a request token: the codes above that apply,
 * 33 invalid or expired request token, 35 invalid token, 41 token not approved.
 */
const TOKEN_REJECTED = [3, 14, 17, 33, 35, 41, ...USER_BLOCKED];

/** Anything longer or with other characters cannot be a TMDB session id. */
const SESSION_ID = /^[A-Za-z0-9._-]{1,256}$/;

function tmdbStatusCode(error: unknown): unknown {
    return ((error as AxiosError).response?.data as { status_code?: unknown } | undefined)?.status_code;
}

/** Run `request`, turning the listed TMDB `status_code`s into `code`. */
async function rejecting<T>(statusCodes: number[], code: ErrorCode, request: () => Promise<T>): Promise<T> {
    try {
        return await request();
    } catch (error) {
        if (statusCodes.includes(tmdbStatusCode(error) as number)) {
            throw new AppError(code, { cause: error });
        }
        throw error;
    }
}

/**
 * Run a request made with the user's session. `blockedCode` is the error for an
 * account TMDB will not serve.
 */
async function asUser<T>(
    sessionId: string,
    request: (query: string) => Promise<T>,
    blockedCode: ErrorCode = "SESSION_EXPIRED",
): Promise<T> {
    if (!SESSION_ID.test(sessionId)) {
        throw new AppError("SESSION_EXPIRED", { detail: "The session id is malformed" });
    }
    const query = `&session_id=${encodeURIComponent(sessionId)}`;
    return rejecting(USER_BLOCKED, blockedCode, () =>
        rejecting(SESSION_REJECTED, "SESSION_EXPIRED", () => request(query)),
    );
}

/**
 * Run a request about one title, where a TMDB 404 means the title does not
 * exist: `MOVIE_NOT_FOUND` for a movie, `TV_NOT_FOUND` for a show.
 */
async function forContent<T>({ kind }: ContentId, request: () => Promise<T>): Promise<T> {
    if (kind === "movie") {
        return forMovie(request);
    }
    try {
        return await request();
    } catch (error) {
        if ((error as AxiosError).response?.status === 404) {
            throw new AppError("TV_NOT_FOUND", { cause: error });
        }
        throw error;
    }
}

function unexpected(what: string): AppError {
    return new AppError("UPSTREAM_ERROR", { detail: `TMDB returned an unexpected ${what} response` });
}

function isText(value: unknown): value is string {
    return typeof value === "string" && value !== "";
}

export async function createRequestToken(): Promise<TmdbRequestToken> {
    const { data } = await tmdbGet<TmdbRequestToken>(endpoint('/authentication/token/new'));
    if (!isText(data?.request_token) || !isText(data.expires_at)) {
        throw unexpected("request token");
    }
    return data;
}

/** Exchange a request token the user has approved for a session id. */
export async function createSession(requestToken: string): Promise<string> {
    const { data } = await rejecting(TOKEN_REJECTED, "SIGN_IN_FAILED", () =>
        tmdbRequest<TmdbSession>('POST', endpoint('/authentication/session/new'), {
            request_token: requestToken,
        }),
    );
    if (!isText(data?.session_id)) {
        throw unexpected("session");
    }
    return data.session_id;
}

export async function deleteSession(sessionId: string): Promise<void> {
    await asUser(sessionId, async () => {
        try {
            await tmdbRequest('DELETE', endpoint('/authentication/session'), { session_id: sessionId });
        } catch (error) {
            // The session is the only resource here, so a 404 means TMDB does not know it.
            if ((error as AxiosError).response?.status === 404) {
                throw new AppError("SESSION_EXPIRED", { cause: error });
            }
            throw error;
        }
    });
}

/** @param signingIn set for the lookup that completes a sign-in. */
export async function getAccount(sessionId: string, { signingIn = false } = {}): Promise<TmdbAccount> {
    const { data } = await asUser(
        sessionId,
        (session) => tmdbGet<TmdbAccount>(`${endpoint('/account')}${session}`),
        signingIn ? "SIGN_IN_FAILED" : "SESSION_EXPIRED",
    );
    if (typeof data?.id !== "number" || typeof data.username !== "string") {
        throw unexpected("account");
    }
    return data;
}

/** The first page (up to 20) of the user's favorites, most recently added first. */
export async function getFavorites(
    accountId: number,
    sessionId: string,
    kind: "movies" | "tv",
): Promise<TmdbFavorite[]> {
    const { data } = await asUser(sessionId, (session) =>
        tmdbGet<TmdbFavoritePage>(
            `${endpoint(`/account/${accountId}/favorite/${kind}`)}${session}&sort_by=created_at.desc&page=1`,
        ),
    );
    if (!Array.isArray(data?.results)) {
        throw unexpected(`favorite ${kind}`);
    }
    return data.results;
}

/** Whether the movie or show is in the user's favorites. */
export async function getFavoriteState(content: ContentId, sessionId: string): Promise<boolean> {
    // A session rejection is recognised first, so it is never reported as a missing title.
    const { data } = await forContent(content, () =>
        asUser(sessionId, (session) =>
            tmdbGet<TmdbAccountStates>(
                `${endpoint(`/${content.kind}/${encodeURIComponent(content.id)}/account_states`)}${session}`,
            ),
        ),
    );
    if (typeof data?.favorite !== "boolean") {
        throw unexpected("account states");
    }
    return data.favorite;
}

export async function setFavorite(
    accountId: number,
    sessionId: string,
    content: ContentId,
    favorite: boolean,
): Promise<void> {
    await forContent(content, () =>
        asUser(sessionId, (session) =>
            tmdbRequest('POST', `${endpoint(`/account/${accountId}/favorite`)}${session}`, {
                media_type: content.kind,
                media_id: Number(content.id),
                favorite,
            }),
        ),
    );
}
