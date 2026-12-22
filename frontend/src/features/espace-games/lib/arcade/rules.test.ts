import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '../i18n';
import { ARCADE_GAMES } from './games';
import { BOOK_TITLES, RANK_NAMES, SCENE_NAMES } from './names';

const read = (url: URL) => readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
const server = new URL('../../../../../../backend/src/component/student-game/', import.meta.url);

describe('ranked games', () => {
    // The server plays every tower again to count its points: with other rules it would refuse real scores.
    it.skipIf(!existsSync(server))('has the same tower rules as the server', () => {
        const file = 'tower.rules.ts';
        expect(read(new URL(file, import.meta.url))).toBe(read(new URL(file, server)));
    });

    it('has a page for each game', () => {
        for (const { slug } of ARCADE_GAMES) {
            const page = new URL(`../../../../app/[locale]/(espace)/espace/games/${slug}/page.tsx`, import.meta.url);
            expect(existsSync(page), slug).toBe(true);
        }
    });

    it('names every rank, scene and book in the three languages', () => {
        for (const locale of LOCALES) {
            expect(RANK_NAMES[locale]).toHaveLength(5);
            expect(SCENE_NAMES[locale]).toHaveLength(SCENE_NAMES.fr.length);
            // The tower gets narrow: some titles must stay short.
            expect(BOOK_TITLES[locale].filter((title) => title.length <= 6).length).toBeGreaterThanOrEqual(3);
        }
    });
});
