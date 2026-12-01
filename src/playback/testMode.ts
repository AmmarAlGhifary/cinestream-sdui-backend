/**
 * QA test modes for playback, asked for with the `testMode` query parameter.
 * Outside production anyone may ask; in production the request must also carry
 * the debug header. A request that is not allowed is served normally.
 */
import type { VercelRequest } from '@vercel/node';
import type { TestMode } from './types';

const DEBUG_HEADER = "x-cinestream-debug";

const TEST_MODES: readonly TestMode[] = ["broken_primary", "bad_policy"];

/** The manifest sent in `broken_primary` mode. `.test` never resolves (RFC 2606). */
export const BROKEN_PRIMARY_MANIFEST_URL = "https://invalid.cinestream.test/404.m3u8";

/** The test mode to apply to this request, or `null` for normal behaviour. */
export function resolveTestMode(req: VercelRequest): TestMode | null {
    const allowed = process.env.NODE_ENV !== "production" || req.headers[DEBUG_HEADER] === "true";
    if (!allowed) {
        return null;
    }
    return TEST_MODES.find((mode) => mode === req.query.testMode) ?? null;
}

/** A test response must never be served to anyone else, so it is not cached. */
export function playbackCacheControl(testMode: TestMode | null): string {
    return testMode ? "no-store" : "public, s-maxage=300, stale-while-revalidate=600";
}
