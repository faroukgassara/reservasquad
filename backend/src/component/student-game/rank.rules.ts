/**
 * The games students can play. The database also knows DOCTORATE, a game that was removed: its old runs stay
 * there, unseen.
 */
export const RankedGame = { BOOK_TOWER: 'BOOK_TOWER', GRAND_ORAL: 'GRAND_ORAL' } as const;
export type RankedGame = keyof typeof RankedGame;

/**
 * Bronze, argent, or, diamant, légende: the points to win in one game, all games played added up,
 * to reach each rank. An average student wins about 500 points in a tower and 4,000 in an oral: argent after
 * two or three games, légende after 50 to 120. These points have nothing to do with the loyalty points of the
 * app.
 */
export const RANK_STEPS: Record<RankedGame, readonly [number, number, number, number, number]> = {
  BOOK_TOWER: [0, 1500, 6000, 20000, 60000],
  GRAND_ORAL: [0, 6000, 25000, 80000, 200000],
};

export interface Rank {
  /** 0 bronze … 4 légende. */
  index: number;
  /** Where this rank starts, and where the next one does (null after légende). */
  from: number;
  next: number | null;
}

export function rankOf(game: RankedGame, points: number): Rank {
  const steps = RANK_STEPS[game];
  const index = steps.findLastIndex((step) => points >= step);
  return { index, from: steps[index], next: steps[index + 1] ?? null };
}
