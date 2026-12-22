import { describe, expect, it } from 'vitest';
import { parseWaitingGames } from './saved';

describe('games kept on the phone', () => {
    it('keeps only whole towers among those waiting to be sent', () => {
        const tower = { userId: 'u1', runId: 'r1', taps: [800, 700] };
        const removedGame = { userId: 'u1', runId: 'r2', game: 'DOCTORATE', moves: '0123' };
        expect(parseWaitingGames([tower, null, { runId: 'r3' }, { ...tower, taps: ['x'] }, removedGame])).toEqual([
            tower,
        ]);
        expect(parseWaitingGames('x')).toEqual([]);
    });
});
