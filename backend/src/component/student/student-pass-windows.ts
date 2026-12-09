import { tunisHour } from './tunis-time';

/**
 * Single-day reception passes with fixed opening windows (Africa/Tunis wall clock).
 * Multi-day abonnements are not timed.
 *
 * Classification is name-first: many till products are "Abonnement…" without
 * subscriptionDuration/unit filled in, so requiring duration===1 would skip the gate.
 */
export type DayPassWindow = 'jour' | 'nuit' | 'complet';

const WINDOWS: Record<DayPassWindow, { startHour: number; endHour: number; hoursLabel: string }> = {
  /** Demi-journée (JOUR): 08:00–15:00 */
  jour: { startHour: 8, endHour: 15, hoursLabel: '08:00–15:00' },
  /** Demi-journée (Nuit): 15:00–00:00 */
  nuit: { startHour: 15, endHour: 24, hoursLabel: '15:00–00:00' },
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
