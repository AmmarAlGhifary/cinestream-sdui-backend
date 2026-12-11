import type { VercelRequest, VercelResponse } from '@vercel/node';

/** Header names are one constant each, so a rename is one line. */
export const SCHEMA_HEADER = "X-SDUI-Schema";
export const BLUEPRINT_VERSION_HEADER = "X-Blueprint-Version";

/** The first Blueprint version whose payload the v2 builders target. */
export const MIN_BLUEPRINT_VERSION = "0.7.0";

export type SchemaVersion = 1 | 2;

type HeaderValue = string | string[] | undefined;

function headerOf(headers: VercelRequest["headers"], name: string): string | undefined {
    // Node lower-cases header names; matching without case also suits other callers.
    const key = Object.keys(headers ?? {}).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
    const value: HeaderValue = key === undefined ? undefined : headers[key];
    return (Array.isArray(value) ? value[0] : value)?.trim();
}

/** The schema number a client asked for: 2 or more means 2, anything unreadable 1. */
function requestedSchema(value: string | undefined): SchemaVersion {
    return value !== undefined && /^\d+$/.test(value) && Number(value) >= 2 ? 2 : 1;
}

interface Semver {
    core: [number, number, number];
    prerelease: boolean;
}

export function parseSemver(value: string | undefined): Semver | null {
    const match = value?.match(/^v?(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/);
    if (!match) {
        return null;
    }
    return { core: [Number(match[1]), Number(match[2]), Number(match[3])], prerelease: match[4] !== undefined };
}

/** Numeric compare, so 0.10.0 is above 0.7.0. A prerelease is below its release. */
export function isAtLeast(value: string | undefined, minimum: string): boolean {
    const version = parseSemver(value);
    const floor = parseSemver(minimum);
    if (!version || !floor) {
        return false;
    }
    for (let i = 0; i < 3; i++) {
        if (version.core[i] !== floor.core[i]) {
            return version.core[i] > floor.core[i];
        }
    }
    return !version.prerelease;
}

/**
 * v2 only for a client that asks for schema 2 or more AND says it has
 * Blueprint 0.7.0 or newer. Every other request, whatever its headers hold,
 * is 1: the app is too old for the screens.
 */
export function negotiateSchema(headers: VercelRequest["headers"]): SchemaVersion {
    return requestedSchema(headerOf(headers, SCHEMA_HEADER)) === 2
        && isAtLeast(headerOf(headers, BLUEPRINT_VERSION_HEADER), MIN_BLUEPRINT_VERSION)
        ? 2
        : 1;
}

/** On every screen response: what it varies on, and which format was served. */
export function setSchemaHeaders(res: VercelResponse, served: SchemaVersion) {
    res.setHeader("Vary", `${SCHEMA_HEADER}, ${BLUEPRINT_VERSION_HEADER}`);
    res.setHeader(SCHEMA_HEADER, String(served));
}
