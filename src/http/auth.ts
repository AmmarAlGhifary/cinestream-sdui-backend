import type { VercelRequest } from '@vercel/node';
import { AppError } from '../errors/appError';

/** Tells the client to discard the session it sent. */
const SESSION_INVALID_HEADER = { "X-Session-Invalid": "true" } as const;

const BEARER = /^Bearer +(.*)$/i;

/** The session id from `Authorization: Bearer <session_id>`, if there is one. */
export function readSessionId(req: VercelRequest): string | undefined {
    return BEARER.exec(req.headers.authorization ?? "")?.[1].trim() || undefined;
}

export function requireSessionId(req: VercelRequest): string {
    const sessionId = readSessionId(req);
    if (sessionId === undefined) {
        throw new AppError("SIGN_IN_REQUIRED", { detail: "No session id in the Authorization header" });
    }
    return sessionId;
}

/** Run `request`, adding `X-Session-Invalid` to a `SESSION_EXPIRED` failure. */
export async function flaggingInvalidSession<T>(request: () => Promise<T>): Promise<T> {
    try {
        return await request();
    } catch (error) {
        if (error instanceof AppError && error.code === "SESSION_EXPIRED") {
            throw new AppError(error.code, {
                detail: error.message,
                cause: error.cause,
                headers: SESSION_INVALID_HEADER,
            });
        }
        throw error;
    }
}
