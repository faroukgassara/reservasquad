import { round3 } from 'src/component/pos/pos.utils';

export const WHEEL_PRIZE_KINDS = ['nothing', 'points', 'buvette', 'pass'] as const;
export type WheelPrizeKind = (typeof WHEEL_PRIZE_KINDS)[number];

export interface WheelSlice {
  key: string;
  label: string;
  kind: WheelPrizeKind;
  /** Chance in percent; all slices together make 100. */
  percent: number;
  /** kind "points" */
  points?: number;
  /** kinds "buvette" and "pass" */
  productId?: string;
}

export const FREE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const WHEEL_MIN_SLICES = 2;
export const WHEEL_MAX_SLICES = 12;

/** Reads the stored JSON, dropping anything that is not a usable slice. */
export function parseSlices(value: unknown): WheelSlice[] {
  if (!Array.isArray(value)) return [];
  const slices: WheelSlice[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const key = typeof row.key === 'string' ? row.key.trim() : '';
    const label = typeof row.label === 'string' ? row.label.trim() : '';
    const kind = WHEEL_PRIZE_KINDS.find((k) => k === row.kind);
    const percent = round3(Number(row.percent));
    if (!key || !label || !kind || !Number.isFinite(percent) || percent < 0) continue;

    if (kind === 'points') {
      const points = round3(Number(row.points));
      if (!(points > 0)) continue;
      slices.push({ key, label, kind, percent, points });
    } else if (kind === 'buvette' || kind === 'pass') {
      const productId = typeof row.productId === 'string' ? row.productId.trim() : '';
      if (!productId) continue;
      slices.push({ key, label, kind, percent, productId });
    } else {
      slices.push({ key, label, kind, percent });
    }
  }
  return slices;
}

/** Why a wheel can't be used, or null when it is fine. */
export function wheelProblem(slices: WheelSlice[]): string | null {
  if (slices.length < WHEEL_MIN_SLICES || slices.length > WHEEL_MAX_SLICES) {
    return `The wheel needs between ${WHEEL_MIN_SLICES} and ${WHEEL_MAX_SLICES} slices`;
  }
  if (new Set(slices.map((s) => s.key)).size !== slices.length) return 'Two slices share the same key';
  const total = round3(slices.reduce((sum, s) => sum + s.percent, 0));
  if (total !== 100) return `The percentages must total 100 (currently ${total})`;
  // A product can run out or be removed; such a spin has to land somewhere that gives nothing.
  const hasProduct = slices.some((s) => s.kind === 'buvette' || s.kind === 'pass');
  if (hasProduct && !slices.some((s) => s.kind === 'nothing')) {
    return 'Add a "nothing" slice: it is used when a prize product is unavailable';
  }
  return null;
}

/** `roll` is a number in [0, 100). A slice at 0% is never drawn. */
export function drawSlice(slices: WheelSlice[], roll: number): WheelSlice {
  let upTo = 0;
  for (const slice of slices) {
    upTo = round3(upTo + slice.percent);
    if (roll < upTo) return slice;
  }
  const drawable = slices.filter((s) => s.percent > 0);
  return drawable[drawable.length - 1];
}

export interface FreeSpinState {
  left: number;
  /** When the free spins come back; null while some are left. */
  nextFreeAt: Date | null;
  /** Window a free spin taken now belongs to. */
  windowStartedAt: Date;
}

/**
 * Free spins come in a 24 h window opened by the first of them; they all return together.
 * `latestWindow` is the window of the student's last free spin and how many it already holds.
 */
export function freeSpinState(
  freeSpins: number,
  latestWindow: { startedAt: Date; used: number } | null,
  now: Date,
): FreeSpinState {
  const open = latestWindow && now.getTime() < latestWindow.startedAt.getTime() + FREE_WINDOW_MS;
  const used = open ? latestWindow.used : 0;
  const windowStartedAt = open ? latestWindow.startedAt : now;
  const left = Math.max(0, freeSpins - used);
  const nextFreeAt = left === 0 && freeSpins > 0 && open ? new Date(windowStartedAt.getTime() + FREE_WINDOW_MS) : null;
  return { left, nextFreeAt, windowStartedAt };
}
