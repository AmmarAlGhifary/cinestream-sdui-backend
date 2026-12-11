import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/account_screen';
import { SESSION, SIGNED_IN } from './helpers/account';
import { fakeTmdb, tmdbError } from './helpers/axiosMock';
import { nodeIds } from './helpers/blueprintNodes';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { errorBody } from './helpers/errors';
import { invoke } from './helpers/http';

vi.mock('axios', () => import('./helpers/axiosMock'));

const BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0' };
const OLD_BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.6.0' };
const VARY = 'X-SDUI-Schema, X-Blueprint-Version';

const account = {
    id: 548,
    username: 'answer fan',
    email: 'never-forwarded@example.invalid',
    avatar: { gravatar: { hash: 'fake-gravatar' }, tmdb: { avatar_path: '/avatar.jpg' } },
};
const movies = {
    results: [
        { id: 42, title: 'The Answer', poster_path: '/answer.jpg' },
        { id: 7, title: 'No Poster', poster_path: null },
    ],
};
const tvShows = { results: [{ id: 1399, name: 'A Show', poster_path: '/show.jpg' }, { id: 66 }] };
const empty = { results: [] };

const routes = (overrides: Record<string, unknown> = {}) => ({
    '/account': account,
    '/account/548/favorite/movies': movies,
    '/account/548/favorite/tv': tvShows,
    ...overrides,
});

const get = (headers: Record<string, string> = BLUEPRINT) =>
    invoke(handler, {}, '/', { headers: { ...SIGNED_IN, ...headers } });

const STATES: [string, Record<string, unknown>][] = [
    ['with favorite movies and shows', {}],
    ['with no favorites', { '/account/548/favorite/movies': empty, '/account/548/favorite/tv': empty }],
    ['without an avatar', { '/account': { ...account, avatar: undefined } }],
];

/** The profile, then a header and a list or text for movies and for shows. */
async function children(overrides: Record<string, unknown> = {}) {
    fakeTmdb.respond(routes(overrides));
    return (await get()).body.body.children;
}

describe('GET /api/account_screen as Blueprint v2', () => {
    beforeEach(() => fakeTmdb.reset());

    it.each(STATES)('returns the account screen %s', async (_label, overrides) => {
        fakeTmdb.respond(routes(overrides));

        const { status, body, headers } = await get();

        expect(status).toBe(200);
        expect(body).toMatchSnapshot();
        expectValidBlueprint(body);
        const all = nodeIds(body);
        expect(new Set(all).size).toBe(all.length);
        expect(headers).toStrictEqual({ vary: VARY, 'x-sdui-schema': '2', 'cache-control': 'private, no-store' });
        expect(JSON.stringify(body)).not.toMatch(/never-forwarded|"#[0-9A-Fa-f]{3,8}"/);
    });

    it('has the v1 app bar as its top bar: the title and the back button', async () => {
        fakeTmdb.respond(routes());

        const v1 = (await get({})).body;
        const { top_bar } = (await get()).body;

        expect(top_bar.title.text).toBe(v1.toolbar.title.text_content);
        expect(top_bar.navigation_icon.icon).toBe(v1.toolbar.navigation_icon.icon_name);
        expect(top_bar.navigation_icon.action).toEqual({ type: 'navigate', destination: 'back' });
        expect(top_bar).not.toHaveProperty('actions');
    });

    it('shows the same favorites as v1, in order, opening the same screens', async () => {
        fakeTmdb.respond(routes());

        const v1 = (await get({})).body.body.children;
        const v2 = (await get()).body.body.children;

        for (const index of [2, 4]) {
            expect(v2[index].orientation).toBe('horizontal');
            expect(v2[index].children.map((card: any) => {
                const [poster, title] = card.children[0].children;
                return [title.text, poster.url, card.action.destination, card.action.params];
            })).toEqual(v1[index].items.map((item: any) =>
                [item.title.text_content, item.poster_url, item.action.destination, item.action.params]));
        }
        expect([v2[1].children[0].text, v2[3].children[0].text]).toEqual([v1[1].title.text_content, v1[3].title.text_content]);
    });

    it('shows the v1 empty texts when there are no favorites', async () => {
        const [, , movieText, , tvText] = await children(STATES[1][1]);

        expect([movieText.type, movieText.text]).toEqual(['text', 'No favorite movies yet']);
        expect([tvText.type, tvText.text]).toEqual(['text', 'No favorite TV shows yet']);
    });

    it('draws a round avatar with the username initials as its fallback', async () => {
        const [profile] = await children();
        const [avatar, , username] = profile.children;

        expect(avatar).toMatchObject({
            type: 'image',
            url: 'https://image.tmdb.org/t/p/w185/avatar.jpg',
            shape: 'circle',
            fallback: { text: 'AF' },
        });
        expect(username.text).toBe('answer fan');
    });

    it('sends a null avatar url when the account has none', async () => {
        const [profile] = await children(STATES[2][1]);

        expect(profile.children[0].url).toBeNull();
        expect(profile.children[0].fallback.text).toBe('AF');
    });

    it('keeps a favorite TMDB returns twice, with unique ids', async () => {
        const twice = { results: [movies.results[0], movies.results[0]] };
        fakeTmdb.respond(routes({ '/account/548/favorite/movies': twice }));

        const { body } = await get();
        const all = nodeIds(body);

        expect(body.body.children[2].children.map((card: any) => card.id)).toEqual(['favorite_movie_42', 'favorite_movie_42_2']);
        expect(new Set(all).size).toBe(all.length);
    });
});

describe('which format GET /api/account_screen serves', () => {
    beforeEach(() => fakeTmdb.reset());

    it.each(STATES)('serves v1, byte for byte, %s with Blueprint 0.6.0', async (_label, overrides) => {
        fakeTmdb.respond(routes(overrides));

        const plain = await get({});
        const old = await get(OLD_BLUEPRINT);

        expect(JSON.stringify(old.body)).toBe(JSON.stringify(plain.body));
        expect(old.body.type).toBe('screen');
        expect(old.headers).toStrictEqual({ vary: VARY, 'x-sdui-schema': '1', 'cache-control': 'private, no-store' });
    });

    it.each<[string, Record<string, string>, string]>([
        ['v2', BLUEPRINT, '2'],
        ['v1', {}, '1'],
    ])('answers a signed-out %s client with the same 401, varying on the format headers', async (_label, asked, served) => {
        const { status, body, headers } = await invoke(handler, {}, '/', { headers: asked });

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SIGN_IN_REQUIRED'));
        expect(headers).toMatchObject({ vary: VARY, 'x-sdui-schema': served });
        expect(headers).not.toHaveProperty('x-session-invalid');
    });

    it.each<[string, Record<string, string>, string]>([
        ['v2', BLUEPRINT, '2'],
        ['v1', {}, '1'],
    ])('flags an invalid session of a %s client as v1 does', async (_label, asked, served) => {
        fakeTmdb.respond(routes({ '/account': tmdbError(401, 3) }));

        const { status, body, headers } = await invoke(handler, {}, '/', {
            headers: { authorization: `Bearer ${SESSION}`, ...asked },
        });

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SESSION_EXPIRED'));
        expect(headers).toMatchObject({ vary: VARY, 'x-sdui-schema': served, 'x-session-invalid': 'true' });
    });
});
