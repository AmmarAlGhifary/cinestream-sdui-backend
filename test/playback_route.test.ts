import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/v1/playback';
import vercelConfig from '../vercel.json';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';
import { movie } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const SHAKA = 'https://storage.googleapis.com/shaka-demo-assets';
const TEARS_OF_STEEL =
    'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8';
const BIG_BUCK_BUNNY = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const BROKEN = 'https://invalid.cinestream.test/404.m3u8';

const CACHED = 'public, s-maxage=300, stale-while-revalidate=600';

const get = (query: Record<string, string>, options: Parameters<typeof invoke>[3] = {}) =>
    invoke(handler, query, '/api/v1/playback', options);

describe('GET /api/v1/playback', () => {
    beforeEach(() => {
        fakeTmdb.reset();
        fakeTmdb.respond({
            '/movie/550': movie(550, { title: 'Fight Club' }),
            '/movie/1': movie(1),
        });
    });

    it('returns the full v1 body', async () => {
        const { status, body, headers } = await get({ mediaId: '550' });

        expect(status).toBe(200);
        expect(body).toStrictEqual({
            schemaVersion: 1,
            mediaId: 'tmdb_550',
            title: 'Fight Club',
            posterUrl: 'https://image.tmdb.org/t/p/w500/poster-550.jpg',
            stream: {
                manifestUrl: TEARS_OF_STEEL,
                fallbackManifestUrl: BIG_BUCK_BUNNY,
                protocol: 'HLS',
                isLive: false,
            },
            playbackPolicy: {
                minBufferMs: 15000,
                maxBufferMs: 50000,
                bufferForPlaybackMs: 1500,
                bufferForPlaybackAfterRebufferMs: 5000,
                maxBitrateCellularBps: 2500000,
                maxBitrateWifiBps: null,
                preferredAudioLang: 'en',
                preferredSubtitleLang: null,
                allowDownload: false,
            },
            markers: { skipIntroStartMs: 5000, skipIntroEndMs: 25000, creditsStartMs: 45000 },
            telemetry: { enabled: false, endpoint: '/api/v1/telemetry/qoe' },
        });
        expect(headers).toStrictEqual({ vary: 'X-CineStream-Debug', 'cache-control': CACHED });
        expect(fakeTmdb.requestedPaths()).toEqual(['/movie/550']);
        expect(fakeTmdb.requestTimeouts()).toEqual([2000]);
    });

    it('applies network and lang', async () => {
        const { body } = await get({ mediaId: 'tmdb_550', network: 'cellular', lang: 'id' });

        expect(body.playbackPolicy).toMatchObject({
            minBufferMs: 10000,
            preferredAudioLang: 'id',
            preferredSubtitleLang: 'id',
        });
    });

    it('returns a null poster when the movie has none, still cached', async () => {
        fakeTmdb.respond({ '/movie/550': movie(550, { poster_path: null }) });

        const { body, headers } = await get({ mediaId: '550' });

        expect(body.posterUrl).toBeNull();
        expect(headers['cache-control']).toBe(CACHED);
    });

    it.each<[string, () => void]>([
        ['does not know the movie', () => fakeTmdb.respond({})],
        ['rejects the key', () => fakeTmdb.respond({ '/movie/550': tmdbError(401) })],
        ['is unreachable', () => fakeTmdb.fail()],
        ['times out', () => fakeTmdb.failCode('ECONNABORTED')],
        ['sends no title', () => fakeTmdb.respond({ '/movie/550': movie(550, { title: '' }) })],
        ['has no API key to use', () => vi.stubEnv('TMDB_API_KEY', '')],
    ])('still plays, uncached, when TMDB %s', async (_label, arrange) => {
        arrange();

        const { status, body, headers } = await get({ mediaId: '550' });

        expect(status).toBe(200);
        expect(headers).toStrictEqual({ vary: 'X-CineStream-Debug', 'cache-control': 'no-store' });
        // How the fallback was decided stays out of the body.
        expect(Object.keys(body)).toEqual([
            'schemaVersion',
            'mediaId',
            'title',
            'posterUrl',
            'stream',
            'playbackPolicy',
            'markers',
            'telemetry',
        ]);
        expect(body.title).toBe('CineStream Feature');
        expect(body.posterUrl).toBeNull();
        expect(body.stream.manifestUrl).toBe(TEARS_OF_STEEL);
    });

    it('swaps only the primary stream in broken_primary mode, uncached', async () => {
        // Movie 1's primary is DASH, so the protocol must change with the URL.
        const { body, headers } = await get({ mediaId: '1', testMode: 'broken_primary' });

        expect(body.stream).toStrictEqual({
            manifestUrl: BROKEN,
            fallbackManifestUrl: BIG_BUCK_BUNNY,
            protocol: 'HLS',
            isLive: false,
        });
        expect(headers['cache-control']).toBe('no-store');
        expect(headers.vary).toBe('X-CineStream-Debug');
    });

    it('serves DASH for that movie otherwise', async () => {
        const { body } = await get({ mediaId: '1' });

        expect(body.stream).toMatchObject({ manifestUrl: `${SHAKA}/sintel/dash.mpd`, protocol: 'DASH' });
    });

    it('ignores testMode in production without the debug header', async () => {
        vi.stubEnv('NODE_ENV', 'production');

        const { body, headers } = await get({ mediaId: '550', testMode: 'broken_primary' });

        expect(body.stream.manifestUrl).toBe(TEARS_OF_STEEL);
        expect(headers['cache-control']).toBe(CACHED);
        expect(headers.vary).toBe('X-CineStream-Debug');
    });

    it('rejects a bad mediaId before calling TMDB', async () => {
        const { status, body, headers } = await get({ mediaId: 'abc' });

        expect(status).toBe(400);
        expect(body).toEqual(errorBody('INVALID_MEDIA_ID'));
        expect(headers.vary).toBe('X-CineStream-Debug');
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it.each([
        ['METHOD_NOT_ALLOWED', 'POST', 'false'],
        ['MAINTENANCE', 'GET', 'true'],
    ] as const)('sends Vary on %s too', async (code, method, maintenance) => {
        vi.stubEnv('MAINTENANCE_MODE', maintenance);

        const { body, headers } = await get({ mediaId: '550' }, { method });

        expect(body).toEqual(errorBody(code));
        expect(headers.vary).toBe('X-CineStream-Debug');
    });
});

describe('vercel.json', () => {
    it('rewrites the playback path before the catch-all', () => {
        const sources = vercelConfig.rewrites.map(({ source }) => source);

        expect(vercelConfig.rewrites).toContainEqual({
            source: '/api/v1/playback/:mediaId',
            destination: '/api/v1/playback?mediaId=:mediaId',
        });
        expect(sources.indexOf('/api/v1/playback/:mediaId')).toBeLessThan(sources.indexOf('/(.*)'));
        expect(sources.at(-1)).toBe('/(.*)');
    });
});
