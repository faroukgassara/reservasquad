/**
 * Opening calendar: a few reusable weekly schedules (Normal, Ramadan, Fermé…)
 * painted on dates. A date with no row follows the default schedule.
 * Dates are Tunis calendar days as `YYYY-MM-DD`, computed in UTC.
 */

export type TimeRange = { opens: string; closes: string };
/** 7 days, Monday first. An empty day is closed. */
export type WeekHours = TimeRange[][];

export const SCHEDULE_COLORS = ['slate', 'sky', 'emerald', 'amber', 'violet', 'rose', 'orange', 'red'] as const;
export type ScheduleColor = (typeof SCHEDULE_COLORS)[number];

export const MAX_RANGES_PER_DAY = 4;
/** Days ahead during which students are told about a change. */
export const NOTICE_DAYS = 3;

export interface ScheduleDef {
  id: string;
  name: string;
  color: ScheduleColor;
  week: WeekHours;
  isDefault: boolean;
}

export interface DayRow {
  date: string;
  scheduleId: string;
  note: string | null;
}

export interface ResolvedDate {
  date: string;
  weekday: number;
  scheduleId: string;
  note: string | null;
  ranges: TimeRange[];
  closed: boolean;
}

/** Consecutive dates with the same schedule and note. */
export interface Period {
  scheduleId: string;
  note: string | null;
  startDate: string;
  endDate: string;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number): string =>
  new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);

/** Every date from `from` to `to`, both included. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) out.push(date);
  return out;
}

export const weekdayOf = (date: string): number => (new Date(toUtc(date)).getUTCDay() + 6) % 7;

function validateDay(ranges: unknown, weekday: string): string | null {
  if (!Array.isArray(ranges)) return `${weekday} must be a list of time ranges`;
  if (ranges.length > MAX_RANGES_PER_DAY) return `${weekday} has more than ${MAX_RANGES_PER_DAY} time ranges`;
  const spans: [number, number][] = [];
  for (const range of ranges as Partial<TimeRange>[]) {
    if (!range || typeof range.opens !== 'string' || typeof range.closes !== 'string') {
      return `${weekday} has an incomplete time range`;
    }
    if (!TIME.test(range.opens) || !TIME.test(range.closes)) return `${weekday} has a time that is not HH:mm`;
    const start = minutes(range.opens);
    let end = minutes(range.closes);
    if (start === end) return `${weekday} has a range that opens and closes at the same time`;
    // Closing earlier than opening means the range runs past midnight (it belongs to the day it starts).
    if (end < start) end += 24 * 60;
    spans.push([start, end]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < spans.length; i += 1) {
    if (spans[i][0] < spans[i - 1][1]) return `${weekday} has overlapping time ranges`;
  }
  return null;
}

/** null when valid, otherwise an English message for the admin. */
export function validateWeek(week: unknown): string | null {
  if (!Array.isArray(week) || week.length !== 7) return 'A week must have 7 days';
  for (let i = 0; i < 7; i += 1) {
    const problem = validateDay(week[i], WEEKDAYS[i]);
    if (problem) return problem;
  }
  return null;
}

/** Hours are shown (and closed days enforced) only once the default schedule has an open day. */
export function isConfigured(schedules: ScheduleDef[]): boolean {
  const fallback = schedules.find((s) => s.isDefault);
  return Boolean(fallback?.week.some((day) => day.length > 0));
}

export function resolveDate(date: string, schedules: ScheduleDef[], rows: Map<string, DayRow>): ResolvedDate {
  const fallback = schedules.find((s) => s.isDefault);
  const row = rows.get(date);
  const schedule = (row && schedules.find((s) => s.id === row.scheduleId)) || fallback;
  const weekday = weekdayOf(date);
  const ranges = schedule ? schedule.week[weekday] ?? [] : [];
  return {
    date,
    weekday,
    scheduleId: schedule?.id ?? '',
    note: row?.note ?? null,
    ranges,
    closed: ranges.length === 0,
  };
}

const sameSlot = (a: ResolvedDate, b: ResolvedDate) => a.scheduleId === b.scheduleId && a.note === b.note;

export function periodAround(date: string, schedules: ScheduleDef[], rows: Map<string, DayRow>, maxDays = 366): Period {
  const here = resolveDate(date, schedules, rows);
  let startDate = date;
  let endDate = date;
  for (let i = 1; i <= maxDays; i += 1) {
    const before = addDays(date, -i);
    if (!sameSlot(resolveDate(before, schedules, rows), here)) break;
    startDate = before;
  }
  for (let i = 1; i <= maxDays; i += 1) {
    const after = addDays(date, i);
    if (!sameSlot(resolveDate(after, schedules, rows), here)) break;
    endDate = after;
  }
  return { scheduleId: here.scheduleId, note: here.note, startDate, endDate };
}

/** First date after `today`, within `withinDays`, whose schedule or note differs from today's. */
export function nextChange(
  today: string,
  schedules: ScheduleDef[],
  rows: Map<string, DayRow>,
  withinDays = NOTICE_DAYS,
): (ResolvedDate & { scheduleName: string }) | null {
  const current = resolveDate(today, schedules, rows);
  for (let i = 1; i <= withinDays; i += 1) {
    const day = resolveDate(addDays(today, i), schedules, rows);
    if (!sameSlot(day, current)) {
      const name = schedules.find((s) => s.id === day.scheduleId)?.name ?? '';
      return { ...day, scheduleName: name };
    }
  }
  return null;
}
