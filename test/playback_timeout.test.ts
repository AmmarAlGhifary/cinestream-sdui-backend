import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { tmdbGet } from '../src/data/tmdb/client';
import { toAppError } from '../src/http/toAppError';

// Real axios against a local server: the fake adapter cannot show that a time limit is enforced.
describe('per-call TMDB timeout', () => {
    let server: Server;

    async function serve(listener: RequestListener) {
        server = createServer(listener);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        return `http://127.0.0.1:${(server.address() as AddressInfo).port}/movie/550`;
    }

    afterEach(() => {
        server.closeAllConnections();
        server.close();
    });

    it.each<[string, RequestListener]>([
        ['that never comes', () => {}],
        [
            'that keeps trickling in',
            (_req, res) => {
                res.writeHead(200, { 'content-type': 'application/json' });
                const drip = setInterval(() => res.write(' '), 20);
                res.on('close', () => clearInterval(drip));
            },
        ],
    ])('gives up on a response %s', async (_label, listener) => {
        const url = await serve(listener);

        const error = await tmdbGet(url, { timeoutMs: 200 }).then(
            () => undefined,
            (failure: unknown) => failure,
        );

        expect(toAppError(error).code).toBe('UPSTREAM_TIMEOUT');
    }, 3000);
});
