import { describe, expect, it } from 'vitest';
import { apiCall, box, gradient, iconButton, screen } from '../src/sdui/blueprint/builders';
import { expectValidBlueprint } from './helpers/blueprintSchema';

describe('Blueprint builders no screen uses yet', () => {
    it('builds a gradient that is valid in a box', () => {
        const scrim = gradient('scrim', {
            direction: 'vertical',
            stops: [{ offset: 0, color: '@scrim', alpha: 0 }, { offset: 1, color: '@scrim' }],
        });

        expect(scrim).toEqual({
            type: 'gradient',
            id: 'scrim',
            direction: 'vertical',
            stops: [{ offset: 0, color: '@scrim', alpha: 0 }, { offset: 1, color: '@scrim' }],
        });
        expectValidBlueprint(screen('test_screen', box('hero', [scrim])));
    });

    it('builds an api_call that keeps its body types and is valid as an action', () => {
        const action = apiCall('POST', 'api/favorite', { movie_id: '550', favorite: true });

        expect(action).toEqual({
            type: 'api_call',
            method: 'POST',
            endpoint: 'api/favorite',
            body: { movie_id: '550', favorite: true },
        });
        expectValidBlueprint(screen('test_screen', iconButton('heart', 'favorite_border', 'Add to favorites', action)));
    });

    it('leaves out an api_call body that is not given', () => {
        expect(apiCall('GET', 'api/search')).toEqual({ type: 'api_call', method: 'GET', endpoint: 'api/search' });
    });

    it('rejects an endpoint with a leading slash, so the schema is really checked', () => {
        const action = apiCall('POST', '/api/favorite');

        expect(() => expectValidBlueprint(screen('test_screen', iconButton('heart', 'favorite', 'Remove', action)))).toThrow();
    });
});
