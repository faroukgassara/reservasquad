import { round3 } from 'src/component/pos/pos.utils';

/**
 * Student points exchange rates — the single place to change them.
 *
 * Earn:  every 1 DT paid at the till gives 1 point (1.7 DT → 1.7 pts).
 * Spend: 1 point is worth 0.10 DT of catalog price (a 1.7 DT item costs 17 pts).
 *
 * Together that returns 10% of what a student spends (1 pt × 0.10 DT per DT spent), the top of
 * the usual range for loyalty programmes (2–10%). Change only these two numbers to tune it.
 *
 * Points keep millime precision (3 decimals), like DT amounts.
 */
export const POINTS_EARNED_PER_DINAR = 1;
export const DINARS_PER_POINT_SPENT = 0.1;

/** Share of spending that comes back as rewards (0.1 = 10%). */
export const REWARD_RETURN_RATE = POINTS_EARNED_PER_DINAR * DINARS_PER_POINT_SPENT;

/** Points credited for a paid till total in DT. */
export function pointsEarnedFor(totalDt: number): number {
  return round3(totalDt * POINTS_EARNED_PER_DINAR);
}

/** Points needed to redeem something priced `priceDt` in the catalog. */
export function pointsCostFor(priceDt: number): number {
  return round3(priceDt / DINARS_PER_POINT_SPENT);
}

/** Prisma returns Decimal columns as objects; every points figure leaves the API as a plain number. */
export function toPoints(value: { toString(): string } | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return round3(Number(value));
}
