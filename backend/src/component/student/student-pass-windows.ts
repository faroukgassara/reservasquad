import { tunisHour, tunisWallClock } from './tunis-time';

/**
 * Single-day reception passes with fixed opening windows (Africa/Tunis wall clock).
 * Multi-day abonnements are not timed.
 *
 * Classification is name-first: many till products are "Abonnement…" without
 * subscriptionDuration/unit filled in, so requiring duration===1 would skip the gate.
 */
export type DayPassWindow = 'jour' | 'nuit' | 'supplement' | 'complet';

/** A morning pass stops here, and its night supplement starts. */
export const MORNING_START_HOUR = 8;
export const MORNING_END_HOUR = 15;

/** Refusals the screens translate: keep them in step with `morningPassError` in the frontend. */
export const MORNING_PASS_ENDED = 'This JOUR pass ended at 15:00';
export const MORNING_PASS_NOT_OPEN = 'This JOUR pass starts at 08:00';

const WINDOWS: Record<DayPassWindow, { startHour: number; endHour: number; hoursLabel: string }> = {
  /** Demi-journée (JOUR): 08:00–15:00 */
  jour: { startHour: MORNING_START_HOUR, endHour: MORNING_END_HOUR, hoursLabel: '08:00–15:00' },
  /** Demi-journée (Nuit): 14:00–00:00. The hour shared with the morning pass is intended. */
  nuit: { startHour: 14, endHour: 24, hoursLabel: '14:00–00:00' },
  /** Supplément nuit: takes over when the morning pass stops. */
  supplement: { startHour: MORNING_END_HOUR, endHour: 24, hoursLabel: '15:00–00:00' },
  /** Journée Complet (+ été): 08:00–00:00 */
  complet: { startHour: 8, endHour: 24, hoursLabel: '08:00–00:00' },
};

function normalizePassName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

/** "7 J", "30 J", "2 Mois", etc. — not reception day passes. */
function isMultiDayPassName(normalized: string): boolean {
  return /\b\d+\s*j\b/.test(normalized) || normalized.includes('mois') || normalized.includes('semaine');
}

/** Map a reception day pass to its window, or null when it is not hour-gated. */
export function classifyTimedDayPass(
  name: string,
  duration: number | null | undefined,
  unit: string | null | undefined,
): DayPassWindow | null {
  // Explicit multi-day period on the product → never hour-gated.
  if (duration != null && duration !== 1) return null;
  if (unit != null && unit !== 'DAY') return null;

  const n = normalizePassName(name);
  if (isMultiDayPassName(n)) return null;

  if (n.includes('supplement') && n.includes('nuit')) return 'supplement';
  if (n.includes('nuit')) return 'nuit';
  if (n.includes('demi')) return 'jour';
  if (n.includes('journee complet')) return 'complet';
  return null;
}

export function hoursLabelForWindow(window: DayPassWindow): string {
  return WINDOWS[window].hoursLabel;
}

export function isTimedDayPassAvailableNow(window: DayPassWindow, at: Date = new Date()): boolean {
  const hour = tunisHour(at);
  const { startHour, endHour } = WINDOWS[window];
  return hour >= startHour && hour < endHour;
}

/** "Supplément nuit": lets a Demi-journée (JOUR) stay after 15:00. */
export function isNightSupplement(name: string): boolean {
  const n = normalizePassName(name);
  return n.includes('supplement') && n.includes('nuit');
}

interface DatedPass {
  productName: string;
  duration: number;
  unit: string;
  /** Calendar days at UTC midnight, like the `Subscription` columns. */
  startDate: Date;
  endDate: Date;
}

function tunisInstant(day: Date, hour: number): Date {
  return tunisWallClock(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, 0);
}

/**
 * The instant a Demi-journée (JOUR) stops being usable: 15:00 in Tunis on its day. Null for every
 * other pass: those last until the end of their last day.
 */
export function passClosesAt(pass: DatedPass): Date | null {
  if (classifyTimedDayPass(pass.productName, pass.duration, pass.unit) !== 'jour') return null;
  return tunisInstant(pass.endDate, MORNING_END_HOUR);
}

/** A morning pass whose hours are over. It stays ACTIVE (paid) in the database, but opens nothing. */
export function isMorningOver(pass: DatedPass, at: Date = new Date()): boolean {
  const closesAt = passClosesAt(pass);
  return closesAt !== null && at >= closesAt;
}

/** A morning pass before 08:00 on its day. */
export function isMorningNotOpen(pass: DatedPass, at: Date = new Date()): boolean {
  return passClosesAt(pass) !== null && at < tunisInstant(pass.startDate, MORNING_START_HOUR);
}

/** Any demi-journée, morning or night, single day or membership. */
export function isHalfDayPass(name: string): boolean {
  return normalizePassName(name).includes('demi');
}

/** Morning half day ends at 15:00 Tunis (Demi-journée JOUR, including multi-day morning memberships). */
export function isMorningHalfDayPass(
  name: string,
  duration: number | null | undefined,
  unit: string | null | undefined,
): boolean {
  const window = classifyTimedDayPass(name, duration, unit);
  if (window === 'jour') return true;
  if (window != null) return false;
  const normalized = normalizePassName(name);
  return normalized.includes('demi') && !normalized.includes('nuit');
}
