/**
 * The public test streams the playback endpoint serves. There is no per-movie
 * video yet, so each movie id is assigned one of them, always the same one.
 */
import type { PlaybackMarkers, PlaybackStream, StreamProtocol } from './types';

interface RegisteredStream {
    /** For readers of this file; not sent to the client. */
    name: string;
    protocol: StreamProtocol;
    manifestUrl: string;
}

/** The order matters: a movie's stream is chosen by its position here. */
const STREAMS: readonly RegisteredStream[] = [
    {
        name: "Angel One",
        protocol: "HLS",
        manifestUrl: "https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8",
    },
    {
        name: "Sintel",
        protocol: "DASH",
        manifestUrl: "https://storage.googleapis.com/shaka-demo-assets/sintel/dash.mpd",
    },
    {
        name: "Tears of Steel",
        protocol: "HLS",
        manifestUrl: "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8",
    },
    {
        name: "Mux Big Buck Bunny",
        protocol: "HLS",
        manifestUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    },
];

const FALLBACK_INDEX = 3;
/** Used when the primary is already the usual fallback. */
const SPARE_FALLBACK_INDEX = 0;

const MARKERS: Readonly<PlaybackMarkers> = Object.freeze({
    skipIntroStartMs: 5000,
    skipIntroEndMs: 25000,
    creditsStartMs: 45000,
});

/**
 * The stream and markers for a movie. `numericId` must be a non-negative
 * integer. The fallback is always a different stream from the primary.
 */
export function resolveStream(numericId: number): { stream: PlaybackStream; markers: PlaybackMarkers } {
    const primaryIndex = numericId % STREAMS.length;
    const primary = STREAMS[primaryIndex];
    const fallback = STREAMS[primaryIndex === FALLBACK_INDEX ? SPARE_FALLBACK_INDEX : FALLBACK_INDEX];

    return {
        stream: {
            manifestUrl: primary.manifestUrl,
            fallbackManifestUrl: fallback.manifestUrl,
            protocol: primary.protocol,
            isLive: false,
        },
        markers: { ...MARKERS },
    };
}
