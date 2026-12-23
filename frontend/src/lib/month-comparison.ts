import type { MonthComparison } from './daily-income-api';
import { formatChange, formatDayRange } from './format';

/** The income of the month beside the same days of last year, or of the month before. */
export function monthComparison(
    month: MonthComparison | null | undefined,
    locale: string,
): { days: string; change: string } | null {
    if (!month?.before) return null;
    const { from, until, income } = month.before;
    const sameYear = from.slice(0, 4) === month.until.slice(0, 4);
    return {
        days: formatDayRange(from, until, locale, {
            day: 'numeric',
            month: 'long',
            ...(sameYear ? {} : { year: 'numeric' }),
        }),
        change: formatChange(month.income / income - 1),
    };
}
