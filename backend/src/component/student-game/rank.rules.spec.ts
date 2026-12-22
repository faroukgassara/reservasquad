import { describe, expect, it } from '@jest/globals';
import { RANK_STEPS, rankOf } from './rank.rules';

describe('ranks', () => {
  it('starts at bronze', () => {
    expect(rankOf('BOOK_TOWER', 0)).toEqual({ index: 0, from: 0, next: RANK_STEPS.BOOK_TOWER[1] });
  });

  it('changes exactly at the step', () => {
    const [, silver, gold] = RANK_STEPS.GRAND_ORAL;
    expect(rankOf('GRAND_ORAL', silver - 1).index).toBe(0);
    expect(rankOf('GRAND_ORAL', silver)).toEqual({ index: 1, from: silver, next: gold });
  });

  it('has nothing after légende', () => {
    const last = RANK_STEPS.GRAND_ORAL[4];
    expect(rankOf('GRAND_ORAL', last * 10)).toEqual({ index: 4, from: last, next: null });
  });

  it('has five ranks for each game, each further than the one before', () => {
    for (const steps of Object.values(RANK_STEPS)) {
      expect(steps).toHaveLength(5);
      expect([...steps].sort((a, b) => a - b)).toEqual([...steps]);
      expect(new Set(steps).size).toBe(5);
    }
  });
});
