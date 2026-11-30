import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ERROR_CATALOG, type ErrorCode } from '../errors/appError';

/** What an endpoint accepts unless it says otherwise. */
export const DEFAULT_METHODS: readonly string[] = ["GET", "HEAD"];

interface ErrorOptions {
    retryAfter?: number;
    /** Methods named in `Allow` on a 405. */
    allow?: readonly string[];
    /** Extra headers for this failure. */
    headers?: Readonly<Record<string, string>>;
}

/** Write the error envelope, with its status and headers, for `code`. */
export function sendError(
    res: VercelResponse,
    req: VercelRequest,
    code: ErrorCode,
    { retryAfter, allow = DEFAULT_METHODS, headers = {} }: ErrorOptions = {},
) {
    const spec = ERROR_CATALOG[code];
    const requestId = req.headers["x-vercel-id"];
    const retrySeconds = retryAfter ?? spec.retryAfter;

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    if (retrySeconds !== undefined) {
        res.setHeader("Retry-After", String(retrySeconds));
    }
    if (code === "METHOD_NOT_ALLOWED") {
        res.setHeader("Allow", allow.join(", "));
    }
    for (const [name, value] of Object.entries(headers)) {
        res.setHeader(name, value);
    }

    return res.status(spec.status).json({
        error: {
            code,
            title: spec.title,
            message: spec.message,
            retryable: spec.retryable,
            ...(typeof requestId === "string" && requestId && { request_id: requestId }),
        },
    });
}
