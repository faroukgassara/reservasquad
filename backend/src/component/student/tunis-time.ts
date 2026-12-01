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

/** How far Tunis wall-clock time is ahead of UTC at a given instant, in ms. */
function tunisOffsetMs(at: Date): number {
  const parts = Object.fromEntries(partsFormat.formatToParts(at).map((part) => [part.type, part.value]));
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

/** The current Tunis calendar month as [start, end) instants. */
export function tunisMonthRange(now: Date = new Date()): { start: Date; end: Date } {
  const [year, month] = tunisDayKey(now).split('-').map(Number);
  return { start: tunisMidnight(year, month - 1, 1), end: tunisMidnight(year, month, 1) };
}
