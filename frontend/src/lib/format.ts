import { startOfDay, toIsoDateKey } from './date-utils';

/**
 * Dates, times and amounts as people read them. Every screen and PDF writes them through this file.
 *
 * - A stored value (an ISO text from the server, or a moment such as `new Date()`) is shown in Tunis time,
 *   whatever the clock of the device. Stored days are UTC midnights and Tunis is ahead of UTC, so they keep
 *   their day too.
 * - A calendar cell (`new Date(year, month, day)`) is a day on the device: it goes through `formatGridDay`
 *   or one of the helpers below it, never through the functions for stored values.
 */
export const TIME_ZONE = 'Africa/Tunis';

type Stored = string | number | Date | null | undefined;

// Arabic uses the Tunisian month names (جانفي) and Latin digits, like the texts of the app.
// English is British: the day comes before the month and hours go to 24.
const DATE_TAGS: Record<string, string> = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-TN-u-nu-latn' };

export function dateTag(locale: string): string {
    return DATE_TAGS[locale] ?? DATE_TAGS.fr;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Creating a formatter is slow and tables need the same one on every row. */
function formatter(tag: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    const key = tag + JSON.stringify(options);
    let found = formatters.get(key);
    if (!found) {
        found = new Intl.DateTimeFormat(tag, { hourCycle: 'h23', ...options });
        formatters.set(key, found);
    }
    return found;
}

/** "2026-12-01T14:30" as typed in a form: no time zone, so it means Tunis time. */
const TYPED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function moment(value: Stored): Date | null {
    if (value === null || value === undefined || value === '') return null;
    const date = typeof value === 'string' && TYPED.test(value) ? fromTunisInput(value) : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

// Stored values

/** A stored date in words, "5 déc. 2026" unless other options are given. Empty when missing or invalid. */
export function formatDate(
    value: Stored,
    locale: string,
    options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
): string {
    const date = moment(value);
    return date ? formatter(dateTag(locale), { ...options, timeZone: TIME_ZONE }).format(date) : '';
}

/** "02/12/2026", whatever the app language. Empty when missing or invalid. */
export function formatDateNumeric(value: Stored): string {
    return formatDate(value, 'fr', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** "14:30". Empty when missing or invalid. */
export function formatTime(value: Stored): string {
    return formatDate(value, 'fr', { hour: '2-digit', minute: '2-digit' });
}

/** "02/12/2026 14:30". Empty when missing or invalid. */
export function formatDateTimeNumeric(value: Stored): string {
    return `${formatDateNumeric(value)} ${formatTime(value)}`.trim();
}

/** "mercredi 2 décembre" */
export function formatDateLong(value: Stored, locale: string): string {
    return formatDate(value, locale, { weekday: 'long', day: 'numeric', month: 'long' });
}

// Calendar cells

export function formatGridDay(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
    // Only its day counts: written from UTC, it stays right if the device changes time zone.
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return formatter(dateTag(locale), { ...options, timeZone: 'UTC' }).format(day);
}

/** "7–21 déc. 2026" */
export function formatGridRange(from: Date, to: Date, locale: string): string {
    const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
    return formatter(dateTag(locale), options).formatRange(day(from), day(to));
}

/** "mer. 2 déc." */
export function formatDayLabel(date: Date, locale: string): string {
    return formatGridDay(date, locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatWeekdayShort(date: Date, locale: string): string {
    return formatGridDay(date, locale, { weekday: 'short' });
}

export function formatMonthShort(date: Date, locale: string): string {
    return formatGridDay(date, locale, { month: 'short' });
}

export function formatDayMonth(date: Date, locale: string): string {
    return formatGridDay(date, locale, { day: 'numeric', month: 'short' });
}

/** "décembre 2026" */
export function formatMonthLabel(date: Date, locale: string): string {
    return formatGridDay(date, locale, { month: 'long', year: 'numeric' });
}

/** Name of a month, 1 to 12. */
export function monthName(month: number, locale: string, style: 'long' | 'short' = 'long'): string {
    return formatGridDay(new Date(2024, month - 1, 1), locale, { month: style });
}

export function monthNames(locale: string): string[] {
    return Array.from({ length: 12 }, (_, index) => monthName(index + 1, locale, 'short'));
}

// Between Tunis time and the device

/** The same moment as a Date whose hours and day, read on this device, are those of Tunis. For calendars. */
export function toTunisClock(value: string | number | Date): Date {
    const parts: Record<string, number> = {};
    const all = formatter('en-GB', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
    }).formatToParts(new Date(value));
    for (const part of all) parts[part.type] = Number(part.value);
    return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Today's cell in a calendar: the Tunis day. */
export function tunisToday(): Date {
    return startOfDay(toTunisClock(new Date()));
}

/** Today in Tunis, "2026-12-02". */
export function tunisTodayKey(): string {
    return toIsoDateKey(toTunisClock(new Date()));
}

/** A moment as a form shows it: "2026-12-02T14:30", Tunis time. */
export function toTunisInput(value: string | number | Date): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const clock = toTunisClock(date);
    return `${toIsoDateKey(clock)}T${pad(clock.getHours())}:${pad(clock.getMinutes())}`;
}

/** The moment meant by "2026-12-02T14:30" in a form. Tunisia is on UTC+1 all year. */
export function fromTunisInput(value: string): Date {
    return new Date(`${value}:00+01:00`);
}

/** When a day begins in Tunis, from a calendar cell or "2026-12-02". For the periods asked to the server. */
export function tunisDayStart(day: Date | string): Date {
    return fromTunisInput(`${typeof day === 'string' ? day : toIsoDateKey(day)}T00:00`);
}

/** The last millisecond of a Tunis day. */
export function tunisDayEnd(day: Date | string): Date {
    return new Date(tunisDayStart(day).getTime() + 24 * 60 * 60 * 1000 - 1);
}

// Numbers and money

const amountFormatter = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/**
 * TND amount with a full-width non-breaking space between thousands, e.g. "20 877,630 DT".
 * fr-* locales use a narrow no-break space (U+202F) that is hard to read in bold digits.
 */
export function formatMoney(value: number | string): string {
    const amount = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(amount)) return String(value);
    return `${amountFormatter.format(amount).replace(/[\u202F\u00A0\s]/g, '\u00A0')}\u00A0DT`;
}

// Arabic keeps Latin digits, like every other figure in the app.
const NUMBER_TAGS: Record<string, string> = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-u-nu-latn' };

/** A plain number: quantities, points, chart axes. French writing unless a language is given. */
export function formatNumber(
    value: number,
    options: Intl.NumberFormatOptions = { maximumFractionDigits: 3 },
    locale = 'fr',
): string {
    return new Intl.NumberFormat(NUMBER_TAGS[locale] ?? NUMBER_TAGS.fr, options).format(value);
}

/** "12,5 %" */
export function formatPercent(value: number): string {
    return `${formatNumber(value, { maximumFractionDigits: 2 })} %`;
}
