/**
 * Calendar boundaries in the business's time zone (Africa/Tunis), as UTC instants for queries.
 * The offset comes from the time-zone database rather than a hard-coded +1, so it stays right
 * if Tunisia ever brings back daylight saving time.
 */
const TIME_ZONE = 'Africa/Tunis';

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/** The Tunis calendar day of an instant, as YYYY-MM-DD. */
export function tunisDayKey(at: Date = new Date()): string {
  return dayKeyFormat.format(at);
}

function tunisParts(at: Date): Record<string, string> {
  return Object.fromEntries(partsFormat.formatToParts(at).map((part) => [part.type, part.value]));
}

/** Tunis wall-clock hour (0–23) of an instant. */
export function tunisHour(at: Date = new Date()): number {
  return Number(tunisParts(at).hour);
}

/** Tunis wall-clock minute (0–59) of an instant. */
export function tunisMinute(at: Date = new Date()): number {
  return Number(tunisParts(at).minute);
}

/** How far Tunis wall-clock time is ahead of UTC at a given instant, in ms. */
function tunisOffsetMs(at: Date): number {
  const parts = tunisParts(at);
  const wallClockAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return wallClockAsUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant Tunis clocks show 00:00 on the given calendar day (monthIndex is 0-based and may overflow). */
export function tunisMidnight(year: number, monthIndex: number, day: number): Date {
  const utcMidnight = Date.UTC(year, monthIndex, day);
  return new Date(utcMidnight - tunisOffsetMs(new Date(utcMidnight)));
}

/** The instant Tunis clocks show the given date and time (monthIndex is 0-based). */
export function tunisWallClock(year: number, monthIndex: number, day: number, hour: number, minute: number): Date {
  const asUtc = Date.UTC(year, monthIndex, day, hour, minute);
  return new Date(asUtc - tunisOffsetMs(new Date(asUtc)));
}

/**
 * "YYYY-MM-DDTHH:mm" read as Tunis wall-clock time. Null when malformed or impossible
 * (month 13, 25:00, 30 February…), which Date.UTC would otherwise silently roll over.
 */
export function parseTunisWallClock(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    return null;
  }
  return tunisWallClock(year, month - 1, day, hour, minute);
}

/** The Tunis calendar day of an instant as [start, end) instants. */
export function tunisDayRange(at: Date = new Date()): { start: Date; end: Date } {
  const [year, month, day] = tunisDayKey(at).split('-').map(Number);
  return { start: tunisMidnight(year, month - 1, day), end: tunisMidnight(year, month - 1, day + 1) };
}

/** The current Tunis week, Monday to Monday, as [start, end) instants. */
export function tunisWeekRange(now: Date = new Date()): { start: Date; end: Date } {
  const [year, month, day] = tunisDayKey(now).split('-').map(Number);
  const sinceMonday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  const monday = day - sinceMonday;
  return { start: tunisMidnight(year, month - 1, monday), end: tunisMidnight(year, month - 1, monday + 7) };
}

/** The current Tunis calendar month as [start, end) instants. */
export function tunisMonthRange(now: Date = new Date()): { start: Date; end: Date } {
  const [year, month] = tunisDayKey(now).split('-').map(Number);
  return { start: tunisMidnight(year, month - 1, 1), end: tunisMidnight(year, month, 1) };
}
