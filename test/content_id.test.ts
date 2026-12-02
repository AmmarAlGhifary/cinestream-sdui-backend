import { describe, expect, it } from 'vitest';
import {
    formatContentId,
    parseBodyContentId,
    parseBodyMovieId,
    parseContentId,
    parseMovieId,
} from '../src/http/params';

const parsers = [
    ['parseContentId', parseContentId],
    ['parseBodyContentId', parseBodyContentId],
] as const;

const accepted: [string, { kind: 'movie' | 'tv'; id: string }][] = [
    ['1', { kind: 'movie', id: '1' }],
    ['550', { kind: 'movie', id: '550' }],
    ['9999999999', { kind: 'movie', id: '9999999999' }],
    ['tv_1', { kind: 'tv', id: '1' }],
    ['tv_1399', { kind: 'tv', id: '1399' }],
    ['tv_9999999999', { kind: 'tv', id: '9999999999' }],
];

const invalid = [
    'tv_', 'tv_abc', 'tv_0', 'tv_01', 'tv_-1', 'tv_1.5', 'tv_12345678901', 'tv__1', 'tv_tv_1', 'tv_ 1', 'tv_1 ',
    'TV_1', 'Tv_1', 'tv1', 'tv-1', 'tmdb_1', 'movie_1', 'tv_1\n', 'tv_1?x=', 'tv_1/../x', ' tv_1',
    'abc', '0', '0550', '-1', '1.5', ' 550', '550\n',
];

describe.each(parsers)('%s', (_name, parse) => {
    it.each(accepted)('accepts %s', (value, expected) => {
        expect(parse(value)).toEqual(expected);
    });

    it.each(invalid)('rejects %j as invalid', (value) => {
        expect(() => parse(value)).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETER' }));
    });

    it('treats an empty value as missing', () => {
        expect(() => parse('')).toThrowError(expect.objectContaining({ code: 'MISSING_PARAMETER' }));
    });
});

describe('parseContentId', () => {
    it('treats an absent value as missing', () => {
        expect(() => parseContentId(undefined)).toThrowError(expect.objectContaining({ code: 'MISSING_PARAMETER' }));
    });

    it.each([[['tv_1', 'tv_2']], [['tv_1']], [['550']]])('rejects the array %j as invalid', (value) => {
        expect(() => parseContentId(value)).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETER' }));
    });
});

describe('parseBodyContentId', () => {
    it.each([undefined, null])('treats %j as missing', (value) => {
        expect(() => parseBodyContentId(value)).toThrowError(expect.objectContaining({ code: 'MISSING_PARAMETER' }));
    });

    it.each([550, 1399, true, ['tv_1'], { id: 1 }])('rejects the non-string %j as invalid', (value) => {
        expect(() => parseBodyContentId(value)).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETER' }));
    });
});

describe('formatContentId', () => {
    it('writes a movie as its digits and a show with the tv_ prefix', () => {
        expect(formatContentId({ kind: 'movie', id: '550' })).toBe('550');
        expect(formatContentId({ kind: 'tv', id: '1399' })).toBe('tv_1399');
    });

    it.each(accepted)('round-trips %s', (value) => {
        expect(formatContentId(parseContentId(value))).toBe(value);
    });
});

describe('the digits-only parsers', () => {
    it.each(['tv_1', 'tv_1399'])('still refuse %s', (value) => {
        expect(() => parseMovieId(value)).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETER' }));
        expect(() => parseBodyMovieId(value)).toThrowError(expect.objectContaining({ code: 'INVALID_PARAMETER' }));
    });

    it('still return the digits', () => {
        expect(parseMovieId('550')).toBe('550');
        expect(parseBodyMovieId('550')).toBe('550');
    });
});
