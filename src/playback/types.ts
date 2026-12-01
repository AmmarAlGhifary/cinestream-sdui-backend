/**
 * The playback contract consumed by the Android client
 * (`GET /api/v1/playback/:mediaId`). Property names and values are part of
 * that contract.
 */
import type { ErrorCode } from '../errors/appError';

/** The connection the client is playing on. */
export type Network = "wifi" | "cellular";

/** The viewer's language. */
export type Lang = "en" | "id";

/** A failure the client can ask for, to exercise how it recovers. */
export type TestMode = "broken_primary" | "bad_policy";

/** The streaming format of a manifest. */
export type StreamProtocol = "HLS" | "DASH";

/** Where to play from. */
export interface PlaybackStream {
    manifestUrl: string;
    /** Played when `manifestUrl` fails. */
    fallbackManifestUrl: string;
    /** The format of `manifestUrl`. */
    protocol: StreamProtocol;
    isLive: false;
}

/** How the player should buffer, pick quality and pick languages. */
export interface PlaybackPolicy {
    minBufferMs: number;
    maxBufferMs: number;
    bufferForPlaybackMs: number;
    bufferForPlaybackAfterRebufferMs: number;
    maxBitrateCellularBps: number;
    /** `null` means no limit. */
    maxBitrateWifiBps: number | null;
    preferredAudioLang: string;
    preferredSubtitleLang: string | null;
    allowDownload: boolean;
}

/** Points of interest in the video, in milliseconds from the start. */
export interface PlaybackMarkers {
    skipIntroStartMs: number | null;
    skipIntroEndMs: number | null;
    creditsStartMs: number | null;
}

/** Quality-of-experience reporting, which is not switched on yet. */
export interface PlaybackTelemetry {
    enabled: false;
    endpoint: "/api/v1/telemetry/qoe";
}

/** Everything the player needs to start a video. */
export interface PlaybackSessionResponse {
    schemaVersion: 1;
    mediaId: string;
    title: string;
    posterUrl: string | null;
    stream: PlaybackStream;
    playbackPolicy: PlaybackPolicy;
    markers: PlaybackMarkers;
    telemetry: PlaybackTelemetry;
}

/** The error envelope every endpoint answers failures with. */
export interface ApiErrorResponse {
    error: {
        code: ErrorCode;
        title: string;
        message: string;
        retryable: boolean;
        request_id?: string;
    };
}
