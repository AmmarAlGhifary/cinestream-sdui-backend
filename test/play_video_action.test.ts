import { describe, expect, it } from 'vitest';
import { playVideo } from '../src/sdui/builders';

describe('playVideo', () => {
    it('builds a play_video_action', () => {
        expect(playVideo('550', 'Fight Club')).toEqual({
            type: 'play_video_action',
            media_id: '550',
            title: 'Fight Club',
        });
    });
});
