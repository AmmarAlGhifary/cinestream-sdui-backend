import { getMoviePlaybackMetadata } from '../data/tmdb/repository';
import { logger } from '../logging/logger';
import { buildPlaybackPolicy } from '../playback/policyBuilder';
import { resolveStream } from '../playback/streamRegistry';
import { BROKEN_PRIMARY_MANIFEST_URL } from '../playback/testMode';
import type { Lang, Network, PlaybackSessionResponse, TestMode } from '../playback/types';
import { posterUrl } from '../screens/shared';

/** Shown when TMDB cannot name the movie. */
const FALLBACK_TITLE = "CineStream Feature";

interface PlaybackRequest {
    mediaId: string;
    /** The TMDB movie id inside `mediaId`. */
    numericId: number;
    network: Network;
    lang: Lang;
    testMode: TestMode | null;
}

interface PlaybackResult {
    session: PlaybackSessionResponse;
    /** TMDB failed, so the title and poster are fallbacks. Not part of the response body. */
    degraded: boolean;
}

interface Metadata {
    metadata: Pick<PlaybackSessionResponse, "title" | "posterUrl">;
    degraded: boolean;
}

/** The title and poster only decorate the player, so a TMDB failure never stops playback. */
async function getMetadata(numericId: number): Promise<Metadata> {
    try {
        const { title, poster_path } = await getMoviePlaybackMetadata(String(numericId));
        const poster = poster_path === null ? null : posterUrl(poster_path);
        return { metadata: { title, posterUrl: poster }, degraded: false };
    } catch (error) {
        logger.warn('Playback metadata unavailable, using the fallback', {
            movieId: numericId,
            reason: (error as Error).message,
        });
        return { metadata: { title: FALLBACK_TITLE, posterUrl: null }, degraded: true };
    }
}

export async function getPlaybackSession({
    mediaId,
    numericId,
    network,
    lang,
    testMode,
}: PlaybackRequest): Promise<PlaybackResult> {
    const { stream, markers } = resolveStream(numericId);
    const { metadata, degraded } = await getMetadata(numericId);

    const session: PlaybackSessionResponse = {
        schemaVersion: 1,
        mediaId,
        ...metadata,
        stream: testMode === "broken_primary"
            ? { ...stream, manifestUrl: BROKEN_PRIMARY_MANIFEST_URL, protocol: "HLS" }
            : stream,
        playbackPolicy: buildPlaybackPolicy(network, lang, testMode),
        markers,
        telemetry: { enabled: false, endpoint: "/api/v1/telemetry/qoe" },
    };

    logger.info('Successfully generated playback session', { mediaId, network, lang, testMode });
    return { session, degraded };
}
