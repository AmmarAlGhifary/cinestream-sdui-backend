import { describe, expect, it, vi } from 'vitest';
import { isAtLeast, negotiateSchema, parseSemver, setSchemaHeaders } from '../src/http/schemaNegotiation';

const ask = (schema?: string | string[], version?: string) =>
    negotiateSchema({
        ...(schema !== undefined && { 'x-sdui-schema': schema }),
        ...(version !== undefined && { 'x-blueprint-version': version }),
    });

describe('negotiateSchema', () => {
    it.each(['0.7.0', '0.10.0', '1.0.0', '1.2.3', 'v0.7.0', '0.7.0+build5', '10.0.0'])(
        'serves v2 for schema 2 and Blueprint %s', (version) => {
            expect(ask('2', version)).toBe(2);
        },
    );

    it.each([undefined, '0.6.0', '0.6.99', '0.7', 'abc', '', '0.7.0-rc.1', '-1.0.0', '0.7.x'])(
        'serves v1 for schema 2 and Blueprint %j', (version) => {
            expect(ask('2', version)).toBe(1);
        },
    );

    it.each([undefined, '1', '0', '', 'abc', '2.0', '-2', '1.9', ' x '])('serves v1 for schema %j, whatever the version', (schema) => {
        expect(ask(schema, '0.7.0')).toBe(1);
        expect(ask(schema, '1.0.0')).toBe(1);
    });

    it.each(['3', '10', '99999999999999999999'])('treats schema %s as v2, never an error', (schema) => {
        expect(ask(schema, '0.7.0')).toBe(2);
    });

    it('trims spaces and reads the first of repeated headers', () => {
        expect(ask(' 2 ', ' 0.7.0 ')).toBe(2);
        expect(ask(['2', '1'], ['0.7.0'])).toBe(2);
    });

    it('serves v1 with no headers at all', () => {
        expect(negotiateSchema({})).toBe(1);
    });
});

describe('versions', () => {
    it('compares numerically', () => {
        expect(isAtLeast('0.10.0', '0.7.0')).toBe(true);
        expect(isAtLeast('0.7.0', '0.10.0')).toBe(false);
        expect(isAtLeast('0.7.0', '0.7.0')).toBe(true);
        expect(isAtLeast('0.6.9', '0.7.0')).toBe(false);
        expect(isAtLeast('0.7.0-beta', '0.7.0')).toBe(false);
        expect(isAtLeast('0.7.1-beta', '0.7.0')).toBe(true);
    });

    it('parses only full semver', () => {
        expect(parseSemver('1.2.3')?.core).toEqual([1, 2, 3]);
        expect(parseSemver('1.2')).toBeNull();
        expect(parseSemver(undefined)).toBeNull();
    });
});

describe('setSchemaHeaders', () => {
    it.each([1, 2] as const)('sets Vary and echoes the served version %i', (served) => {
        const setHeader = vi.fn();

        setSchemaHeaders({ setHeader } as any, served);

        expect(setHeader).toHaveBeenCalledWith('Vary', 'X-SDUI-Schema, X-Blueprint-Version');
        expect(setHeader).toHaveBeenCalledWith('X-SDUI-Schema', String(served));
    });
});
