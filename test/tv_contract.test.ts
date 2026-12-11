import { beforeEach, describe, expect, it, vi } from 'vitest';
import detail from '../api/movie_detail_screen';
import home from '../api/home';
import list from '../api/movie_list_screen';
import { formatContentId, parseContentId } from '../src/http/params';
import { SESSION, SIGNED_IN } from './helpers/account';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { invokeV2 as invoke } from './helpers/http';
import { movieDetail, onTheAir, similar, similarTv, trending, tvDetail, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

/** Every value stored under `key`, at any depth. */
function valuesOf(node: unknown, key: string, found: unknown[] = []): unknown[] {
    if (Array.isArray(node)) {
        node.forEach((child) => valuesOf(child, key, found));
    } else if (node && typeof node === 'object') {
        for (const [name, child] of Object.entries(node)) {
            if (name === key) {
                found.push(child);
            }
            valuesOf(child, key, found);
        }
    }
    return found;
}

const tvRoutes = { '/tv/77': tvDetail, '/tv/77/similar': similarTv, '/tv/77/account_states': { id: 77, favorite: false } };
const movieRoutes = { '/movie/42': movieDetail, '/movie/42/similar': similar, '/movie/42/account_states': { id: 42, favorite: false } };

async function tvDetailBody() {
    fakeTmdb.respond(tvRoutes);
    return (await invoke(detail, { movie_id: 'tv_77' }, '/', { headers: SIGNED_IN })).body;
}

async function tvScreens() {
    fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': onTheAir });
    const homeBody = (await invoke(home)).body;
    const tvCarousel = homeBody.body.children.find((child: any) => child.id === 'tv_carousel');

    fakeTmdb.respond(tvRoutes);
    const listBody = (await invoke(list, { list_type: 'similar', movie_id: 'tv_77' })).body;

    return { 'home TV row': tvCarousel, 'TV detail': await tvDetailBody(), 'similar shows list': listBody };
}

describe('the TV screens as a contract', () => {
    beforeEach(() => fakeTmdb.reset());

    it('uses only component and action types that the movie detail screen already uses', async () => {
        fakeTmdb.respond(movieRoutes);
        const movie = (await invoke(detail, { movie_id: '42' }, '/', { headers: SIGNED_IN })).body;
        const show = await tvDetailBody();

        const types = (body: unknown) => new Set(valuesOf(body, 'type'));
        expect([...types(show)].filter((type) => !types(movie).has(type))).toEqual([]);
        expect(types(show).size).toBeGreaterThan(5);
        expect(valuesOf(show, 'icon')).toEqual(valuesOf(movie, 'icon'));
    });

    it('writes every id so that the detail route and favorites read it back unchanged', async () => {
        const screens = await tvScreens();

        for (const [name, body] of Object.entries(screens)) {
            const ids = [...valuesOf(body, 'movie_id'), ...valuesOf(body, 'params').flatMap((p) => valuesOf(p, 'movie_id'))];
            expect(ids.length, name).toBeGreaterThan(0);
            for (const id of ids) {
                expect(typeof id, name).toBe('string');
                expect(id, name).toMatch(/^tv_[1-9][0-9]*$/);
                expect(formatContentId(parseContentId(id as string)), name).toBe(id);
            }
        }
    });

    it('gives every card an action that opens the detail screen', async () => {
        const screens = await tvScreens();
        const cards: any[] = [];
        const collect = (node: any) => {
            if (node?.type === 'card') cards.push(node);
            else if (node && typeof node === 'object') Object.values(node).forEach(collect);
        };
        collect(screens);

        expect(cards.length).toBeGreaterThan(20);
        for (const card of cards) {
            expect(card.action.destination).toBe('movie_detail_screen');
            expect(card.id.endsWith(card.action.params.movie_id), card.id).toBe(true);
        }
    });

    it('never sends a null or "null" poster, backdrop or image outside the account screen', async () => {
        const screens = await tvScreens();

        for (const [name, body] of Object.entries(screens)) {
            const images = valuesOf(body, 'url');
            expect(images.length, name).toBeGreaterThan(0);
            for (const url of images) {
                expect(url, name).toEqual(expect.stringMatching(/^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[^/]+\.jpg$/));
            }
        }
    });
});

describe('a TV detail request with a session', () => {
    it.each([
        ['accepted', undefined],
        ['rejected by TMDB', tmdbError(401, 3)],
        ['unknown to TMDB', tmdbError(404, 37)],
    ])('keeps the session id out of the logs when it is %s', async (_label, states) => {
        const lines: string[] = [];
        for (const level of ['log', 'warn', 'error', 'debug'] as const) {
            vi.spyOn(console, level).mockImplementation((...args) => void lines.push(args.join(' ')));
        }
        fakeTmdb.reset();
        fakeTmdb.respond({ ...tvRoutes, ...(states && { '/tv/77/account_states': states }) });

        const { status } = await invoke(detail, { movie_id: 'tv_77' }, '/', { headers: SIGNED_IN });

        expect(status).toBe(200);
        expect(lines.length).toBeGreaterThan(0);
        expect(lines.join('\n')).not.toContain(SESSION);
    });
});
