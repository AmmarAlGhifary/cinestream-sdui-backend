import { describe, expect, it } from 'vitest';
import { resolveStream } from '../src/playback/streamRegistry';

const SHAKA = 'https://storage.googleapis.com/shaka-demo-assets';
const ANGEL_ONE = `${SHAKA}/angel-one-hls/hls.m3u8`;
const SINTEL = `${SHAKA}/sintel/dash.mpd`;
const TEARS_OF_STEEL =
    'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8';
const BIG_BUCK_BUNNY = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

describe('resolveStream', () => {
    it.each([
        [0, 'HLS', ANGEL_ONE, BIG_BUCK_BUNNY],
        [1, 'DASH', SINTEL, BIG_BUCK_BUNNY],
        [2, 'HLS', TEARS_OF_STEEL, BIG_BUCK_BUNNY],
        [3, 'HLS', BIG_BUCK_BUNNY, ANGEL_ONE],
        [550, 'HLS', TEARS_OF_STEEL, BIG_BUCK_BUNNY],
    ])('picks the streams for id %i', (id, protocol, manifestUrl, fallbackManifestUrl) => {
        expect(resolveStream(id)).toEqual({
            stream: { manifestUrl, fallbackManifestUrl, protocol, isLive: false },
            markers: { skipIntroStartMs: 5000, skipIntroEndMs: 25000, creditsStartMs: 45000 },
        });
    });

    // 9999999999 is the largest id a `mediaId` can name.
    it.each([1000, 1001, 1002, 1003, 2147483647, 2147483648, 9999999996, 9999999999])(
        'treats large id %i like its remainder',
        (id) => {
            expect(resolveStream(id)).toEqual(resolveStream(id % 4));
        },
    );

    it.each([0, 1, 2, 3])('gives remainder %i the same stream every time, with a different fallback', (id) => {
        const { stream } = resolveStream(id);

        expect(resolveStream(id)).toEqual(resolveStream(id));
        expect(stream.fallbackManifestUrl).not.toBe(stream.manifestUrl);
    });

    it('returns new objects each time', () => {
        resolveStream(1).markers.creditsStartMs = 0;

        expect(resolveStream(1).markers.creditsStartMs).toBe(45000);
    });
});
