import { tunisTodayKey } from './format';

/** The figure of a month (0 = January). Null when nothing is known. */
type FigureOf = (year: number, month: number) => number | null;

export interface YearComparison {
    /** The year of the headline: the current one at the latest, even when bookings exist for the next. */
    year: number;
    previous: number | null;
    /** Everything known for that year. */
    total: number;
    /** The months that are over, against the same months of the year before. */
    same: { first: number; last: number; total: number; before: number; change: number | null } | null;
    /** Per month that is over. */
    average: number | null;
    best: { month: number; value: number } | null;
    /** The month of that year that is not over. */
    current: number | null;
    /** The month that grew the most. */
    growth: { month: number; change: number } | null;
    /** Null for a month that is not over, or that had nothing the year before. */
    changeOf: (month: number) => number | null;
}

const MONTHS = Array.from({ length: 12 }, (_, month) => month);
const ratio = (value: number | null, before: number | null) => (value !== null && before ? value / before - 1 : null);

/** Two years side by side. Part of a year against a whole one would show a fall that did not happen. */
export function compareYears(years: number[], figureOf: FigureOf, today = tunisTodayKey()): YearComparison {
    const [thisYear, thisMonth] = today.split('-').map(Number);
    const begun = years.filter((year) => year <= thisYear).sort((a, b) => b - a);
    const year = begun[0] ?? thisYear;
    const previous = begun[1] ?? null;

    const over = MONTHS.filter((month) => year < thisYear || month < thisMonth - 1);
    const sum = (from: number, months: number[]) => months.reduce((total, month) => total + (figureOf(from, month) ?? 0), 0);

    const changeOf = (month: number) =>
        previous !== null && over.includes(month) ? ratio(figureOf(year, month), figureOf(previous, month)) : null;

    const first = previous === null ? -1 : MONTHS.findIndex((month) => Boolean(figureOf(previous, month)));
    const compared = first < 0 ? [] : over.filter((month) => month >= first);
    const totals = previous !== null && compared.length > 0 ? { total: sum(year, compared), before: sum(previous, compared) } : null;

    const active = over.filter((month) => figureOf(year, month) !== null);
    const highest = (valueOf: (month: number) => number | null) =>
        MONTHS.reduce<{ month: number; value: number } | null>((top, month) => {
            const value = valueOf(month);
            return value === null || (top && top.value >= value) ? top : { month, value };
        }, null);
    const best = highest((month) => figureOf(year, month) || null);
    const growth = highest(changeOf);

    return {
        year,
        previous,
        total: sum(year, MONTHS),
        same: totals && { first: compared[0], last: compared[compared.length - 1], ...totals, change: ratio(totals.total, totals.before) },
        average: active.length > 0 ? sum(year, active) / active.length : null,
        best,
        current: year === thisYear ? thisMonth - 1 : null,
        growth: growth && { month: growth.month, change: growth.value },
        changeOf,
    };
}
