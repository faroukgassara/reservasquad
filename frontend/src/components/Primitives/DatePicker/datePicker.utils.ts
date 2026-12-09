import { EInputStatus } from '@/Enum/Enum';

export function resolveInputStatus(error?: boolean, status?: EInputStatus): EInputStatus {
    if (error) return EInputStatus.error;
    return status ?? EInputStatus.default;
}

export function hasDateValue(value?: string): boolean {
    return value !== undefined && value.length > 0;
}

export function parseDateValue(value?: string): Date | null {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day);
}

export function formatDateValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function formatDateDisplay(value?: string): string {
    const date = parseDateValue(value);
    if (!date) return '';
    return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(date);
}

export function isSameDay(a: Date, b: Date): boolean {
    return (
        a.getFullYear() === b.getFullYear()
        && a.getMonth() === b.getMonth()
        && a.getDate() === b.getDate()
    );
}

export function isSameMonth(date: Date, month: Date): boolean {
    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
}

const INTL_LOCALES: Record<string, string> = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-TN' };

export function intlLocale(locale: string): string {
    return INTL_LOCALES[locale] ?? INTL_LOCALES.fr;
}

/** Short weekday names, Monday first. */
export function weekdayLabels(locale: string): string[] {
    // Arabic short names are whole words; the narrow form is the usual one letter.
    const narrow = locale === 'ar';
    const format = new Intl.DateTimeFormat(intlLocale(locale), { weekday: narrow ? 'narrow' : 'short' });
    // 1 January 2024 was a Monday.
    return Array.from({ length: 7 }, (_, index) => {
        const name = format.format(new Date(2024, 0, 1 + index));
        return narrow ? name : name.slice(0, 2);
    });
}

export function getMonthStartWeekday(year: number, month: number): number {
    const weekday = new Date(year, month, 1).getDay();
    return weekday === 0 ? 6 : weekday - 1;
}

export function getDaysInMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

export function buildCalendarDays(viewDate: Date): Array<{ date: Date; inCurrentMonth: boolean }> {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const leadingEmpty = getMonthStartWeekday(year, month);
    const cells: Array<{ date: Date; inCurrentMonth: boolean }> = [];

    for (let index = 0; index < leadingEmpty; index += 1) {
        const date = new Date(year, month, index - leadingEmpty + 1);
        cells.push({ date, inCurrentMonth: false });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
        cells.push({ date: new Date(year, month, day), inCurrentMonth: true });
    }

    while (cells.length % 7 !== 0) {
        const lastDate = cells[cells.length - 1].date;
        const date = new Date(lastDate);
        date.setDate(date.getDate() + 1);
        cells.push({ date, inCurrentMonth: false });
    }

    return cells;
}
