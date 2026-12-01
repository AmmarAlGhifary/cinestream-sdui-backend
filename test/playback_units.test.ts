import type { VercelRequest } from '@vercel/node';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/errors/appError';
import { buildPlaybackPolicy, clampPolicy } from '../src/playback/policyBuilder';
import { playbackCacheControl, resolveTestMode } from '../src/playback/testMode';
import type { PlaybackPolicy } from '../src/playback/types';
import { parseLang, parseMediaId, parseNetwork } from '../src/playback/validators';

function buffers(policy: PlaybackPolicy) {
    const { minBufferMs, maxBufferMs, bufferForPlaybackMs, bufferForPlaybackAfterRebufferMs } = policy;
    return [minBufferMs, maxBufferMs, bufferForPlaybackMs, bufferForPlaybackAfterRebufferMs];
}

function withBuffers([minBufferMs, maxBufferMs, bufferForPlaybackMs, bufferForPlaybackAfterRebufferMs]: number[]) {
    return {
        ...buildPlaybackPolicy('wifi', 'en', null),
        minBufferMs,
        maxBufferMs,
        bufferForPlaybackMs,
        bufferForPlaybackAfterRebufferMs,
    };
}

function request(testMode: unknown, debug?: string) {
    return {
        query: { testMode },
        headers: debug === undefined ? {} : { 'x-cinestream-debug': debug },
    } as unknown as VercelRequest;
}

describe('parseMediaId', () => {
    it.each(['550', 'tmdb_550'])('accepts %s', (value) => {
        expect(parseMediaId(value)).toEqual({ mediaId: 'tmdb_550', numericId: 550 });
    });

    it.each<[string, string | string[] | undefined]>([
        ['absent', undefined],
        ['empty', ''],
        ['an array', ['550']],
        ['the prefix alone', 'tmdb_'],
        ['a doubled prefix', 'tmdb_tmdb_550'],
        ['an upper-case prefix', 'TMDB_550'],
        ['another prefix', 'imdb_550'],
        ['a leading zero', 'tmdb_0550'],
        ['zero', '0'],
        ['eleven digits', '12345678901'],
        ['text', 'abc'],
        ['a trailing newline', '550\n'],
        ['a leading space', ' 550'],
        ['a path', '550/../../account'],
        ['a query', 'tmdb_550?api_key=x'],
    ])('rejects %s', (_label, value) => {
        expect(() => parseMediaId(value)).toThrow(AppError);
        expect(() => parseMediaId(value)).toThrow(expect.objectContaining({ code: 'INVALID_MEDIA_ID' }));
    });
});

describe('parseNetwork and parseLang', () => {
    it('keep allowed values', () => {
        expect([parseNetwork('wifi'), parseNetwork('cellular')]).toEqual(['wifi', 'cellular']);
        expect([parseLang('en'), parseLang('id')]).toEqual(['en', 'id']);
    });

    it.each([undefined, '', 'WIFI', 'ID', 'fr', ' id', ['cellular'], ['id']])('fall back for %j', (value) => {
        expect(parseNetwork(value)).toBe('wifi');
        expect(parseLang(value)).toBe('en');
    });
});

describe('buildPlaybackPolicy', () => {
    it('builds the wifi policy in English', () => {
        expect(buildPlaybackPolicy('wifi', 'en', null)).toEqual({
            minBufferMs: 15000,
            maxBufferMs: 50000,
            bufferForPlaybackMs: 1500,
            bufferForPlaybackAfterRebufferMs: 5000,
            maxBitrateCellularBps: 2500000,
            maxBitrateWifiBps: null,
            preferredAudioLang: 'en',
            preferredSubtitleLang: null,
            allowDownload: false,
        });
    });

    it('builds the cellular policy in Indonesian', () => {
        const policy = buildPlaybackPolicy('cellular', 'id', 'broken_primary');

        expect(buffers(policy)).toEqual([10000, 30000, 2500, 5000]);
        expect(policy.preferredAudioLang).toBe('id');
        expect(policy.preferredSubtitleLang).toBe('id');
    });

    it.each(['wifi', 'cellular'] as const)('sends invalid buffers on %s in bad_policy mode', (network) => {
        const normal = buildPlaybackPolicy(network, 'en', null);

        expect(buildPlaybackPolicy(network, 'en', 'bad_policy')).toEqual({
            ...normal,
            minBufferMs: -100,
            maxBufferMs: 50,
        });
        expect(buildPlaybackPolicy(network, 'en', null)).toEqual(normal);
    });
});

describe('clampPolicy', () => {
    it.each<[string, number[], number[]]>([
        ['a valid policy', [15000, 50000, 1500, 5000], [15000, 50000, 1500, 5000]],
        ['the bad_policy values', [-100, 50, 1500, 5000], [5000, 5000, 1500, 5000]],
        ['everything inverted', [3, 2, 4, 1], [500, 500, 500, 500]],
        ['a floor that cascades', [1, 1, 9000, 1], [9000, 9000, 9000, 9000]],
        ['NaN', [NaN, NaN, NaN, NaN], [500, 500, 500, 500]],
        ['infinity', [Infinity, Infinity, -Infinity, Infinity], [500, 500, 500, 500]],
    ])('handles %s', (_label, input, expected) => {
        expect(buffers(clampPolicy(withBuffers(input)))).toEqual(expected);
    });

    it.each<[string, number[], number[]]>([
        ['all zeros', [0, 0, 0, 0], [500, 500, 500, 500]],
        ['all negative', [-1, -50000, -1500, -5000], [500, 500, 500, 500]],
        ['one NaN among valid values', [15000, NaN, 1500, 5000], [15000, 15000, 1500, 5000]],
        ['an infinite maximum', [15000, Infinity, 1500, 5000], [15000, 15000, 1500, 5000]],
        ['an infinite start buffer', [15000, 50000, Infinity, 5000], [15000, 50000, 500, 5000]],
        ['a minimum above the maximum', [60000, 50000, 1500, 5000], [60000, 60000, 1500, 5000]],
    ])('handles %s', (_label, input, expected) => {
        expect(buffers(clampPolicy(withBuffers(input)))).toEqual(expected);
    });

    it('orders every combination of awkward values', () => {
        const values = [-Infinity, -100, 0, 499, 500, 501, 5000, 50000, NaN, Infinity];
        const combinations = values.flatMap((a) =>
            values.flatMap((b) => values.flatMap((c) => values.map((d) => [a, b, c, d]))),
        );

        const broken = combinations.filter((input) => {
            const [min, max, start, rebuffer] = buffers(clampPolicy(withBuffers(input)));
            const ordered = 500 <= start && start <= rebuffer && rebuffer <= min && min <= max;
            return !(ordered && Number.isFinite(max));
        });

        expect(broken).toEqual([]);
    });

    it.each(['wifi', 'cellular'] as const)('leaves the %s preset unchanged', (network) => {
        const preset = buildPlaybackPolicy(network, 'id', null);

        expect(clampPolicy(preset)).toStrictEqual(preset);
    });

    it('changes nothing but the buffers', () => {
        const input = withBuffers([-1, -1, -1, -1]);
        const { minBufferMs, maxBufferMs, bufferForPlaybackMs, bufferForPlaybackAfterRebufferMs, ...rest } =
            clampPolicy(input);

        expect(input).toMatchObject(rest);
    });

    it('does not change its input', () => {
        const input = Object.freeze(withBuffers([-1, -1, -1, -1]));

        expect(clampPolicy(input)).not.toBe(input);
        expect(buffers(input)).toEqual([-1, -1, -1, -1]);
    });
});

describe('resolveTestMode', () => {
    it.each(['broken_primary', 'bad_policy'])('allows %s outside production', (mode) => {
        vi.stubEnv('NODE_ENV', 'development');

        expect(resolveTestMode(request(mode))).toBe(mode);
    });

    it('needs the debug header in production', () => {
        vi.stubEnv('NODE_ENV', 'production');

        expect(resolveTestMode(request('bad_policy'))).toBeNull();
        expect(resolveTestMode(request('bad_policy', 'TRUE'))).toBeNull();
        expect(resolveTestMode(request('bad_policy', '1'))).toBeNull();
        expect(resolveTestMode(request('bad_policy', 'true'))).toBe('bad_policy');
    });

    it.each(['', 'True', 'true ', 'false', 'true, true', ['true']])(
        'ignores the debug header value %j in production',
        (value) => {
            vi.stubEnv('NODE_ENV', 'production');

            expect(resolveTestMode(request('bad_policy', value as string))).toBeNull();
        },
    );

    it.each([undefined, '', 'BAD_POLICY', 'other', ['bad_policy']])('ignores %j', (mode) => {
        vi.stubEnv('NODE_ENV', 'development');

        expect(resolveTestMode(request(mode, 'true'))).toBeNull();
    });
});

describe('playbackCacheControl', () => {
    it('caches normal responses only', () => {
        expect(playbackCacheControl(null)).toBe('public, s-maxage=300, stale-while-revalidate=600');
        expect(playbackCacheControl('broken_primary')).toBe('no-store');
        expect(playbackCacheControl('bad_policy')).toBe('no-store');
    });
});
