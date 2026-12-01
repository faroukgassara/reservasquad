/**
 * Pure attendance-streak rules (no database), so they can be unit-tested.
 * Day keys are Africa/Tunis calendar days formatted YYYY-MM-DD.
 */

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDayKey(value: string): boolean {
  return DAY_KEY.test(value);
}

export function previousDayKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export interface StreakRun {
  /** Consecutive days ending today (or yesterday, when today has no visit yet). */
  length: number;
  /** First day of that run; null when there is no current streak. */
  startKey: string | null;
}

/**
 * The current streak. A streak stays alive until the end of the day after the last visit,
 * so a student who came yesterday still sees their streak this morning.
 */
export function currentStreakRun(dayKeys: Iterable<string>, todayKey: string): StreakRun {
  const days = new Set(dayKeys);
  let cursor = days.has(todayKey) ? todayKey : previousDayKey(todayKey);
  if (!days.has(cursor)) return { length: 0, startKey: null };

  let length = 0;
  let startKey = cursor;
  while (days.has(cursor)) {
    length += 1;
    startKey = cursor;
    cursor = previousDayKey(cursor);
  }
  return { length, startKey };
}

/** Claim period for a streak tier: one claim per tier per streak run. */
export function streakPeriodKey(run: StreakRun): string | null {
  return run.startKey ? `streak:${run.startKey}` : null;
}

/**
 * Whether a streak tier was already claimed during the current run.
 * Claims made before the switch to run keys were stored under the claim day (YYYY-MM-DD);
 * any of those on or after the run's first day belong to this run too.
 */
export function streakTierClaimedInRun(
  claims: Iterable<{ tierKey: string; periodKey: string }>,
  tierKey: string,
  run: StreakRun,
): boolean {
  if (!run.startKey) return false;
  const runKey = streakPeriodKey(run);
  for (const claim of claims) {
    if (claim.tierKey !== tierKey) continue;
    if (claim.periodKey === runKey) return true;
    if (isDayKey(claim.periodKey) && claim.periodKey >= run.startKey) return true;
  }
  return false;
}

/* ------------------------------------------------------------------------------------------------
 * Stamp card: a card of N days (N = the highest stamp tier) that starts over once it is full.
 * Tier rewards on a card stay claimable after the student moves on to the next card; each claim
 * goes to the oldest card that earned it. Claims stored before cards existed ("lifetime") are
 * card 0.
 * ---------------------------------------------------------------------------------------------- */

/** Card size used when no stamp tier is configured (nothing can be claimed then anyway). */
const DEFAULT_CARD_SIZE = 5;

export function stampCardPeriodKey(cardIndex: number): string {
  return `card:${cardIndex}`;
}

function claimedCards(claims: Iterable<{ tierKey: string; periodKey: string }>, tierKey: string): Set<number> {
  const cards = new Set<number>();
  for (const claim of claims) {
    if (claim.tierKey !== tierKey) continue;
    if (claim.periodKey === 'lifetime') cards.add(0);
    const match = /^card:(\d+)$/.exec(claim.periodKey);
    if (match) cards.add(Number(match[1]));
  }
  return cards;
}

export interface StampTierState {
  /** Oldest card whose reward for this tier was earned but not claimed yet; null if none. */
  claimCard: number | null;
  /** Already claimed on the card being shown. */
  claimedOnShownCard: boolean;
}

export interface StampCardState {
  cardSize: number;
  /** The card shown to the student: the oldest with a reward waiting, else the one in progress. */
  shownCard: number;
  /** Stamps on the shown card (0..cardSize). */
  progressInCard: number;
  tiers: Map<string, StampTierState>;
}

export function stampCardState(
  totalDays: number,
  tiers: ReadonlyArray<{ key: string; threshold: number }>,
  claims: Iterable<{ tierKey: string; periodKey: string }>,
): StampCardState {
  const claimList = [...claims];
  const cardSize = tiers.length > 0 ? Math.max(...tiers.map((tier) => tier.threshold)) : DEFAULT_CARD_SIZE;

  const claimCardByTier = new Map<string, number | null>();
  for (const tier of tiers) {
    const claimed = claimedCards(claimList, tier.key);
    let claimCard: number | null = null;
    // Card c earns this tier once the student reaches day c × cardSize + threshold.
    for (let card = 0; card * cardSize + tier.threshold <= totalDays; card += 1) {
      if (!claimed.has(card)) {
        claimCard = card;
        break;
      }
    }
    claimCardByTier.set(tier.key, claimCard);
  }

  const waiting = [...claimCardByTier.values()].filter((card): card is number => card !== null);
  const shownCard = waiting.length > 0 ? Math.min(...waiting) : Math.floor(totalDays / cardSize);
  const progressInCard = Math.min(cardSize, Math.max(0, totalDays - shownCard * cardSize));

  const tierStates = new Map<string, StampTierState>();
  for (const tier of tiers) {
    tierStates.set(tier.key, {
      claimCard: claimCardByTier.get(tier.key) ?? null,
      claimedOnShownCard: claimedCards(claimList, tier.key).has(shownCard),
    });
  }
  return { cardSize, shownCard, progressInCard, tiers: tierStates };
}
