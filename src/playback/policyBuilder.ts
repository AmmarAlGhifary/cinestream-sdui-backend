/** The buffering and quality policy sent with a playback session. */
import type { Lang, Network, PlaybackPolicy, TestMode } from './types';

/** The shortest start buffer a policy may ask for. */
const MIN_BUFFER_FOR_PLAYBACK_MS = 500;

type Buffers = Pick<
    PlaybackPolicy,
    "minBufferMs" | "maxBufferMs" | "bufferForPlaybackMs" | "bufferForPlaybackAfterRebufferMs"
>;

const BUFFERS: Readonly<Record<Network, Readonly<Buffers>>> = {
    wifi: {
        minBufferMs: 15000,
        maxBufferMs: 50000,
        bufferForPlaybackMs: 1500,
        bufferForPlaybackAfterRebufferMs: 5000,
    },
    cellular: {
        minBufferMs: 10000,
        maxBufferMs: 30000,
        bufferForPlaybackMs: 2500,
        bufferForPlaybackAfterRebufferMs: 5000,
    },
};

/** Values ExoPlayer rejects, sent on request so the client's own guard can be tested. */
const BAD_BUFFERS: Readonly<Partial<Buffers>> = { minBufferMs: -100, maxBufferMs: 50 };

const MAX_CELLULAR_BITRATE_BPS = 2_500_000;

/** `value`, raised to `floor` when it is lower or not a finite number. */
function atLeast(value: number, floor: number): number {
    return Number.isFinite(value) && value > floor ? value : floor;
}

/**
 * Raise the buffer durations until they satisfy what ExoPlayer requires:
 * 500 <= bufferForPlayback <= bufferForPlaybackAfterRebuffer <= minBuffer <= maxBuffer.
 * Returns a new policy.
 */
export function clampPolicy(policy: PlaybackPolicy): PlaybackPolicy {
    // The order matters: each floor is the value clamped just before it.
    const bufferForPlaybackMs = atLeast(policy.bufferForPlaybackMs, MIN_BUFFER_FOR_PLAYBACK_MS);
    const bufferForPlaybackAfterRebufferMs = atLeast(policy.bufferForPlaybackAfterRebufferMs, bufferForPlaybackMs);
    const minBufferMs = atLeast(policy.minBufferMs, bufferForPlaybackAfterRebufferMs);
    const maxBufferMs = atLeast(policy.maxBufferMs, minBufferMs);

    return { ...policy, minBufferMs, maxBufferMs, bufferForPlaybackMs, bufferForPlaybackAfterRebufferMs };
}

/**
 * The policy for a viewer's network and language. It is always clamped, except
 * in the `bad_policy` test mode, which exists to send an invalid one.
 */
export function buildPlaybackPolicy(network: Network, lang: Lang, testMode: TestMode | null): PlaybackPolicy {
    const policy: PlaybackPolicy = {
        ...BUFFERS[network],
        maxBitrateCellularBps: MAX_CELLULAR_BITRATE_BPS,
        maxBitrateWifiBps: null,
        preferredAudioLang: lang,
        preferredSubtitleLang: lang === "id" ? "id" : null,
        allowDownload: false,
    };

    return testMode === "bad_policy" ? { ...policy, ...BAD_BUFFERS } : clampPolicy(policy);
}
