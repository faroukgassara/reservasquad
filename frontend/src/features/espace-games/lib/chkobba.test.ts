import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, legalMoves, partnerSeat, teamOf, type ChkobbaState } from './chkobba';

const cardsIn = (state: ChkobbaState) =>
    state.deck.length + state.table.length + [...state.hands, ...state.captures].reduce((sum, pile) => sum + pile.length, 0);

describe('chkobba', () => {
    it('deals 3 cards each and 4 on the table, the same for the same seed', () => {
        const match = createMatch(4, 7);
        expect(match.table).toHaveLength(4);
        expect(match.hands.map((hand) => hand.length)).toEqual([3, 3, 3, 3]);
        expect(createMatch(4, 7)).toEqual(match);
    });

    it('seats partners across the table', () => {
        expect([0, 1, 2, 3].map((seat) => teamOf(seat, 4))).toEqual([0, 1, 0, 1]);
        expect(partnerSeat(1, 4)).toBe(3);
        expect(partnerSeat(1, 2)).toBeNull();
    });

    it.each([2, 4] as const)('plays a whole round with %i players without losing a card', (players) => {
        let state = createMatch(players, 11);
        for (let turn = 0; turn < 60 && state.phase === 'playing'; turn += 1) {
            expect(cardsIn(state)).toBe(40);
            const next = applyMove(state, legalMoves(state, state.turn)[0]);
            expect(next).not.toBeNull();
            state = next!;
        }
        expect(state.phase).not.toBe('playing');
        expect(cardsIn(state)).toBe(40);
    });

    it('refuses a card that is not in the hand', () => {
        expect(applyMove(createMatch(2, 3), { handIndex: 9, take: [] })).toBeNull();
    });
});
