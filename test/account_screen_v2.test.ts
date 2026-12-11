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

    it('has a top bar with the title and the back button', async () => {
        fakeTmdb.respond(routes());

        const { top_bar } = (await get()).body;

        expect(top_bar.title.text).toBe('Account');
        expect(top_bar.navigation_icon.icon).toBe('arrow_back');
        expect(top_bar.navigation_icon.action).toEqual({ type: 'navigate', destination: 'back' });
        expect(top_bar).not.toHaveProperty('actions');
    });

    it('shows the favorites in order, each opening its detail screen', async () => {
        const [, movieHeader, movieCards, tvHeader, tvCards] = await children();
        const rows = (carousel: any) => carousel.children.map((card: any) => {
            const [poster, title] = card.children[0].children;
            return [title.text, poster.url, card.action.destination, card.action.params.movie_id];
        });

        expect([movieHeader.children[0].text, tvHeader.children[0].text]).toEqual(['Favorite movies', 'Favorite TV shows']);
        expect([movieCards.orientation, tvCards.orientation]).toEqual(['horizontal', 'horizontal']);
        expect(rows(movieCards)).toEqual([
            ['The Answer', 'https://image.tmdb.org/t/p/w500/answer.jpg', 'movie_detail_screen', '42'],
            ['No Poster', null, 'movie_detail_screen', '7'],
        ]);
        expect(rows(tvCards)).toEqual([
            ['A Show', 'https://image.tmdb.org/t/p/w500/show.jpg', 'movie_detail_screen', 'tv_1399'],
            ['', null, 'movie_detail_screen', 'tv_66'],
        ]);
    });

    it('says so when there are no favorites', async () => {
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

describe('GET /api/account_screen sign-in as Blueprint v2', () => {
    beforeEach(() => fakeTmdb.reset());

    it('answers a signed-out client with 401, varying on the format headers', async () => {
        const { status, body, headers } = await invoke(handler, {}, '/', { headers: BLUEPRINT });

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SIGN_IN_REQUIRED'));
        expect(headers).toMatchObject({ vary: VARY, 'x-sdui-schema': '2' });
        expect(headers).not.toHaveProperty('x-session-invalid');
    });

    it('flags an invalid session', async () => {
        fakeTmdb.respond(routes({ '/account': tmdbError(401, 3) }));

        const { status, body, headers } = await get();

        expect(status).toBe(401);
        expect(body).toStrictEqual(errorBody('SESSION_EXPIRED'));
        expect(headers).toMatchObject({ vary: VARY, 'x-sdui-schema': '2', 'x-session-invalid': 'true' });
    });
});
