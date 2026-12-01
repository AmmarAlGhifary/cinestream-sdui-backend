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

describe('GET /api/v1/playback validation', () => {
    beforeEach(() => {
        fakeTmdb.reset();
        fakeTmdb.respond({ '/movie/550': movie(550) });
    });

    it.each<[string, string | string[] | undefined]>([
        ['empty', ''],
        ['absent', undefined],
        ['text', 'abc'],
        ['zero', '0'],
        ['a leading zero', '0550'],
        ['the prefix alone', 'tmdb_'],
        ['text after the prefix', 'tmdb_abc'],
        ['an upper-case prefix', 'TMDB_550'],
        ['another prefix', 'imdb_550'],
        ['a trailing space', '550 '],
        ['an injection attempt', '550;DROP'],
        ['a path traversal', '../550'],
        ['eleven digits', '12345678901'],
        ['eleven digits after the prefix', 'tmdb_12345678901'],
        ['a repeated parameter', ['550', '550']],
        ['an array of one', ['550']],
    ])('answers %s with the INVALID_MEDIA_ID envelope', async (_label, mediaId) => {
        const query = mediaId === undefined ? {} : { mediaId: mediaId as string };

        const { status, body, headers } = await get(query, { headers: { 'x-vercel-id': 'iad1::abc' } });

        expect(status).toBe(400);
        expect(body).toStrictEqual({
            error: { ...errorBody('INVALID_MEDIA_ID').error, request_id: 'iad1::abc' },
        });
        expect(headers).toStrictEqual({
            vary: 'X-CineStream-Debug',
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
        });
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });

    it.each<[string, string | string[]]>([
        ['unknown', 'ethernet'],
        ['empty', ''],
        ['repeated', ['cellular', 'id']],
    ])('falls back silently when network and lang are %s', async (_label, value) => {
        const { status, body } = await get({ mediaId: '550', network: value as string, lang: value as string });

        expect(status).toBe(200);
        expect(body.playbackPolicy).toMatchObject({
            minBufferMs: 15000,
            preferredAudioLang: 'en',
            preferredSubtitleLang: null,
        });
    });

    it('answers HEAD like GET', async () => {
        const { status, headers } = await get({ mediaId: '550' }, { method: 'HEAD' });

        expect(status).toBe(200);
        expect(headers['cache-control']).toBe(CACHED);
    });

    it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('rejects %s, naming the allowed methods', async (method) => {
        const { status, headers } = await get({ mediaId: '550' }, { method });

        expect(status).toBe(405);
        expect(headers.allow).toBe('GET, HEAD');
        expect(fakeTmdb.requestedPaths()).toEqual([]);
    });
});

describe('GET /api/v1/playback test mode gate', () => {
    const DEBUG = { headers: { 'x-cinestream-debug': 'true' } };

    beforeEach(() => {
        fakeTmdb.reset();
        fakeTmdb.respond({ '/movie/550': movie(550) });
    });

    /** Whether each test mode changed the response, and how it may be cached. */
    async function outcome(testMode: string, options: Parameters<typeof get>[1] = {}) {
        const { body, headers } = await get({ mediaId: '550', testMode }, options);
        return {
            broken: body.stream.manifestUrl === BROKEN,
            buffers: [body.playbackPolicy.minBufferMs, body.playbackPolicy.maxBufferMs],
            cache: headers['cache-control'],
        };
    }

    const NORMAL = { broken: false, buffers: [15000, 50000], cache: CACHED };
    const BROKEN_PRIMARY = { broken: true, buffers: [15000, 50000], cache: 'no-store' };
    const BAD_POLICY = { broken: false, buffers: [-100, 50], cache: 'no-store' };

    const MODES = [
        ['broken_primary', BROKEN_PRIMARY],
        ['bad_policy', BAD_POLICY],
    ] as const;

    it.each(MODES)('applies %s in production with the debug header', async (mode, expected) => {
        vi.stubEnv('NODE_ENV', 'production');

        expect(await outcome(mode, DEBUG)).toEqual(expected);
    });

    it.each(MODES)('applies %s in development without the header', async (mode, expected) => {
        vi.stubEnv('NODE_ENV', 'development');

        expect(await outcome(mode)).toEqual(expected);
    });

    it.each(MODES)('ignores %s in production without the exact header', async (mode) => {
        vi.stubEnv('NODE_ENV', 'production');

        for (const value of [undefined, 'TRUE', '1', 'false', '']) {
            const headers: Record<string, string> = value === undefined ? {} : { 'x-cinestream-debug': value };
            expect(await outcome(mode, { headers })).toEqual(NORMAL);
        }
    });

    it.each(['', 'BAD_POLICY', 'broken-primary', 'anything'])('ignores the unknown testMode "%s"', async (mode) => {
        vi.stubEnv('NODE_ENV', 'production');

        expect(await outcome(mode, DEBUG)).toEqual(NORMAL);
    });

    it('caches a normal response that carries the header but no testMode', async () => {
        vi.stubEnv('NODE_ENV', 'production');

        const { headers } = await get({ mediaId: '550' }, DEBUG);

        expect(headers['cache-control']).toBe(CACHED);
    });
});

describe('GET /api/v1/playback logs', () => {
    it('keeps credentials out, even when TMDB fails', async () => {
        const lines: string[] = [];
        for (const level of ['log', 'warn', 'error', 'debug'] as const) {
            vi.spyOn(console, level).mockImplementation((...args) => void lines.push(args.join(' ')));
        }
        fakeTmdb.reset();
        fakeTmdb.fail(new Error('connect failed for /movie/550?api_key=test-key'));

        await get(
            { mediaId: '550', session_id: 'secret-session', api_key: 'secret-query-key' },
            { headers: { authorization: 'Bearer secret-bearer' } },
        );

        const output = lines.join('\n');
        expect(output).toContain('Playback metadata unavailable');
        expect(output).not.toMatch(/test-key|secret-session|secret-query-key|secret-bearer/);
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
