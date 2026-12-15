import { ESubscriptionStatus, Prisma } from 'src/generated/prisma/client';
import { addDays, isLibraryDayPass, periodEnd } from 'src/component/pos/pos.utils';

/**
 * Which pass a student has today, and when a renewal would start.
 * A paid renewal is ACTIVE before it starts, so "the pass ending last" is not "the pass of today".
 * Dates are calendar days at UTC midnight, like the `Subscription` columns.
 */
export interface PassPeriod {
  startDate: Date;
  endDate: Date;
  duration: number;
  unit: string;
}

/** The renewal opens for the last 7 days of a pass, its last day included. */
export const RENEWAL_WINDOW_DAYS = 7;

const DAY_MS = 86_400_000;

/** Among active passes: the one running today. When several run at once, the one ending last. */
export function currentPass<T extends PassPeriod>(active: T[], today: Date): T | null {
  return active
    .filter((pass) => pass.startDate <= today && pass.endDate >= today)
    .reduce<T | null>((best, pass) => (!best || pass.endDate > best.endDate ? pass : best), null);
}

/** Among active passes: the first one that has not started yet. */
export function nextPass<T extends PassPeriod>(active: T[], today: Date): T | null {
  return active
    .filter((pass) => pass.startDate > today)
    .reduce<T | null>((best, pass) => (!best || pass.startDate < best.startDate ? pass : best), null);
}

/** First day of a renewal, or null when the pass cannot be renewed from the app now. */
export function renewalStart(current: PassPeriod, next: PassPeriod | null, today: Date): Date | null {
  if (next || isLibraryDayPass(current.duration, current.unit)) return null;
  const daysLeft = Math.round((current.endDate.getTime() - today.getTime()) / DAY_MS);
  if (daysLeft < 0 || daysLeft >= RENEWAL_WINDOW_DAYS) return null;
  return addDays(current.endDate, 1);
}

/** Whether a pass starting on `start` ends before the next paid one begins. */
export function fitsBefore(
  next: PassPeriod | null,
  start: Date,
  duration: number,
  unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR',
): boolean {
  return !next || periodEnd(start, duration, unit) < next.startDate;
}

/** Night passes of a day; keep only those `isNightSupplement` says are one (accents, spelling). */
export function nightPassesOn(day: Date): Prisma.SubscriptionWhereInput {
  return {
    deletedAt: null,
    status: ESubscriptionStatus.ACTIVE,
    startDate: day,
    productName: { contains: 'nuit', mode: 'insensitive' },
  };
}

/** The customer has no active pass ending later: nothing is paid for after this one. */
export function noLaterPass(endDate: Date): Prisma.CreditClientWhereInput {
  return {
    subscriptions: {
      none: { status: ESubscriptionStatus.ACTIVE, deletedAt: null, endDate: { gt: endDate } },
    },
  };
}
