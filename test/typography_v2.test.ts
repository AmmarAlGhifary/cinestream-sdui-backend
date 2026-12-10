import { beforeEach, describe, expect, it, vi } from 'vitest';
import account from '../api/account_screen';
import detail from '../api/movie_detail_screen';
import home from '../api/home';
import list from '../api/movie_list_screen';
import { account as tmdbAccount, SIGNED_IN } from './helpers/account';
import { fakeTmdb } from './helpers/axiosMock';
import { expectValidBlueprint } from './helpers/blueprintSchema';
import { invoke } from './helpers/http';
import { movieDetail, onTheAir, similar, trending, upcoming } from './fixtures/movies';

vi.mock('axios', () => import('./helpers/axiosMock'));

const BLUEPRINT = { 'X-SDUI-Schema': '2', 'X-Blueprint-Version': '0.7.0' };
const TOP_BAR_TITLE = { style: 'headline', modifier: { font_weight: 700, text_color: '@on_background' } };
const HEADING = { font_size: 22, font_weight: 700, text_color: '@on_background', padding: { top: 5, start: 3 } };

/** The node with this `id`, at any depth. */
function find(value: unknown, id: string): any {
    if (!value || typeof value !== 'object') return undefined;
    if ((value as { id?: unknown }).id === id) return value;
    for (const child of Object.values(value)) {
        const found = find(child, id);
        if (found) return found;
    }
}

async function homeBody() {
    fakeTmdb.respond({ '/trending/movie/week': trending, '/movie/upcoming': upcoming, '/tv/on_the_air': onTheAir });
    return (await invoke(home, {}, '/', { headers: BLUEPRINT })).body;
}

async function detailBody() {
    fakeTmdb.respond({ '/movie/42': movieDetail, '/movie/42/similar': similar });
    return (await invoke(detail, { movie_id: '42' }, '/', { headers: BLUEPRINT })).body;
}

async function signedInAccount() {
    fakeTmdb.respond({
        '/account': tmdbAccount,
        '/account/548/favorite/movies': { results: [] },
        '/account/548/favorite/tv': { results: [] },
    });
    return (await invoke(account, {}, '/', { headers: { ...BLUEPRINT, ...SIGNED_IN } })).body;
}

describe('v1 typography on v2 screens', () => {
    beforeEach(() => fakeTmdb.reset());

    it('weighs the top bar title and the hero title', async () => {
        for (const body of [await homeBody(), await detailBody()]) {
            expect(body.top_bar.title).toMatchObject(TOP_BAR_TITLE);
            expect(body.top_bar.background_color).toBe('@background');
            expect(find(body, 'hero_title').modifier).toEqual(HEADING);
            expectValidBlueprint(body);
        }
    });

    it('draws section headers as v1 does: no row padding, centred, See All in the secondary colour', async () => {
        const body = await homeBody();

        for (const prefix of ['trending', 'upcoming', 'tv']) {
            const header = find(body, `${prefix}_header`);
            expect(header.modifier).toEqual({ width: { type: 'fill' } });
            expect(find(header, `${prefix}_title`).modifier).toEqual({ ...HEADING, weight: 1, alignment: 'center' });
        }
        expect(find(body, 'trending_see_all').modifier).toEqual({ alignment: 'center', text_color: '@secondary' });
        expect(find(await detailBody(), 'similar_title').modifier).toMatchObject(HEADING);
    });

    it('draws the Overview header smaller, further in and not bold', async () => {
        expect(find(await detailBody(), 'overview_title').modifier).toEqual({
            font_size: 16,
            text_color: '@on_background',
            padding: { top: 5, start: 10 },
        });
    });

    it('colours View Details and weighs the card titles', async () => {
        const body = await homeBody();

        expect(find(body, 'hero_view_details').modifier).toEqual({ text_color: '@on_background' });
        const [, title] = find(body, 'trending_carousel').children[0].children[0].children;
        expect(title).toMatchObject({ style: 'body', max_lines: 2, modifier: { font_weight: 600 } });
    });

    it('gives the list and account top bars the same title style and background', async () => {
        fakeTmdb.respond({ '/trending/movie/week': trending });
        const listBody = (await invoke(list, { list_type: 'trending' }, '/', { headers: BLUEPRINT })).body;
        const accountBody = await signedInAccount();

        for (const body of [listBody, accountBody]) {
            expect(body.top_bar.title).toMatchObject(TOP_BAR_TITLE);
            expect(body.top_bar.background_color).toBe('@background');
            expectValidBlueprint(body);
        }
    });

    it('draws the account section titles like the home ones', async () => {
        const body = await signedInAccount();

        for (const [prefix, title] of [['favorite_movie', 'Favorite movies'], ['favorite_tv', 'Favorite TV shows']]) {
            expect(find(body, `${prefix}_header`).modifier).toEqual({ width: { type: 'fill' } });
            expect(find(body, `${prefix}_title`)).toMatchObject({ text: title, modifier: { ...HEADING, alignment: 'center' } });
        }
    });
});
