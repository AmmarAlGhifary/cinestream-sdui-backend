import { readdirSync, readFileSync } from 'node:fs';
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

describe('play_video_action on screens', () => {
    const filesIn = (folder: string) => {
        const url = new URL(`../${folder}/`, import.meta.url);
        const names = readdirSync(url, { recursive: true, encoding: 'utf8' }).filter((name) => /\.(ts|snap)$/.test(name));
        return names.map((name) => ({ name: `${folder}/${name}`, text: readFileSync(new URL(name, url), 'utf8') }));
    };

    // Released apps cannot handle the action. Delete this when a release can.
    it.each(['api', 'src/screens', 'src/usecases', 'test/__snapshots__'])('is not used in %s', (folder) => {
        const files = filesIn(folder);

        expect(files.length).toBeGreaterThan(0);
        expect(files.filter(({ text }) => /playVideo|play_video_action/.test(text)).map(({ name }) => name)).toEqual([]);
    });
});
