/**
 * Date helper utilities extracted from export-weekly-calendar-pdf
 * to avoid pulling jspdf and heavy PDF libraries into non-PDF pages (calendar, portal booking, etc.).
 */

export function startOfDay(date: Date): Date {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

export function startOfWeek(date: Date): Date {
    const d = startOfDay(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
}

export function addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}

export function endOfDay(date: Date): Date {
    const d = new Date(date);
    d.setHours(23, 59, 59, 999);
    return d;
}

export function startOfMonth(date: Date): Date {
    const d = startOfDay(date);
    d.setDate(1);
    return d;
}

export function addMonths(date: Date, months: number): Date {
    const d = new Date(date);
    d.setMonth(d.getMonth() + months, 1);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    // 31 January + 1 month is the end of February, not 3 March.
    d.setDate(Math.min(date.getDate(), lastDay));
    return d;
}

export function isSameDay(a: Date, b: Date): boolean {
    return a.toDateString() === b.toDateString();
}

export function toIsoDateKey(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatTime(iso: string, locale: string): string {
    return new Date(iso).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

export function formatDayLabel(date: Date, locale: string): string {
    return date.toLocaleDateString(dayFirstLocale(locale), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });
}

export function formatWeekdayShort(date: Date, locale: string): string {
    return date.toLocaleDateString(locale, { weekday: 'short' });
}

export function formatMonthShort(date: Date, locale: string): string {
    return date.toLocaleDateString(locale, { month: 'short' });
}

export function formatDayMonth(date: Date, locale: string): string {
    return date.toLocaleDateString(dayFirstLocale(locale), { day: 'numeric', month: 'short' });
}

export function formatMonthLabel(date: Date, locale: string): string {
    return date.toLocaleDateString(locale, {
        month: 'long',
        year: 'numeric',
    });
}

export function monthNames(locale: string): string[] {
    const formatter = new Intl.DateTimeFormat(locale, { month: 'short' });
    return Array.from({ length: 12 }, (_, i) => formatter.format(new Date(2024, i, 1)));
}


/** Numeric dates are always day/month/year (jj/mm/aaaa), whatever the app language. */
const NUMERIC_DATE = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const NUMERIC_DATE_TIME = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
});

/** "02/12/2026". Empty for a missing or invalid value. */
export function formatDateNumeric(value: string | number | Date | null | undefined): string {
    if (value === null || value === undefined || value === '') return '';
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? '' : NUMERIC_DATE.format(date);
}

/** "02/12/2026 14:30". Empty for a missing or invalid value. */
export function formatDateTimeNumeric(value: string | number | Date | null | undefined): string {
    if (value === null || value === undefined || value === '') return '';
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? '' : NUMERIC_DATE_TIME.format(date).replace(',', '');
}

/**
 * Locale for dates written with month names: English as en-GB, so the day still comes first
 * ("2 December", not "December 2"). French and Arabic already put the day first.
 */
export function dayFirstLocale(locale: string): string {
    return locale === 'en' || locale.startsWith('en-') ? 'en-GB' : locale;
}
