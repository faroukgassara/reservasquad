import { describe, expect, it } from 'vitest';
import { compareYears } from './year-comparison';

/** `{ 2025: [100, 100, …] }`, January first. A missing month is a month without any figure. */
type Figures = Record<number, (number | null)[]>;
const compare = (figures: Figures, today: string) =>
    compareYears(Object.keys(figures).map(Number), (year, month) => figures[year]?.[month] ?? null, today);
const all = (value: number, months = 12) => Array.from({ length: months }, () => value);

describe('compareYears', () => {
    it('compares the months that are over with the same months of the year before', () => {
        const result = compare({ 2025: all(100), 2026: [...all(110, 11), 30] }, '2026-12-23');
        expect(result).toMatchObject({ year: 2026, previous: 2025, total: 1240 });
        expect(result.same).toMatchObject({ first: 0, last: 10, total: 1210, before: 1100 });
        expect(result.same?.change).toBeCloseTo(0.1);
    });

    it('never puts a year that has not begun in the headline', () => {
        const result = compare({ 2025: all(100), 2026: all(100, 11), 2027: [5] }, '2026-12-23');
        expect(result).toMatchObject({ year: 2026, previous: 2025 });
        expect(result.same?.change).toBe(0);
    });

    it('begins with the first month known in the year before', () => {
        const result = compare({ 2025: [...all(0, 9).map(() => null), 100, 100, 100], 2026: all(150, 11) }, '2026-12-23');
        expect(result.same).toMatchObject({ first: 9, last: 10, total: 300, before: 200 });
        expect(result.same?.change).toBeCloseTo(0.5);
        expect(compare({ 2025: [...all(0, 9), 100, 100, 100], 2026: all(150, 11) }, '2026-12-23').same).toEqual(result.same);
    });

    it('has nothing to compare in January, nor without a year before', () => {
        expect(compare({ 2025: all(100), 2026: [40] }, '2026-01-10').same).toBeNull();
        expect(compare({ 2026: all(100, 11) }, '2026-12-23')).toMatchObject({ previous: null, same: null });
    });

    it('compares twelve months once a year is over', () => {
        expect(compare({ 2024: all(100), 2025: all(50) }, '2026-03-02')).toMatchObject({
            year: 2025,
            same: { first: 0, last: 11, change: -0.5 },
            current: null,
        });
    });

    it('keeps the month that is not over out of the average, but not out of the records', () => {
        const result = compare({ 2026: [100, 300, 500] }, '2026-03-20');
        expect(result.average).toBe(200);
        expect(result.best).toEqual({ month: 2, value: 500 });
        expect(compare({ 2026: [70] }, '2026-01-10').average).toBeNull();
        expect(compare({ 2026: [0, 0] }, '2026-03-20').best).toBeNull();
    });

    it('says how each month changed, and nothing for a month that is not over or came from zero', () => {
        const { changeOf, growth, current } = compare({ 2025: [100, 0, 100, 100], 2026: [150, 80, 90, 10] }, '2026-04-20');
        expect([0, 1, 2, 3, 4].map(changeOf)).toEqual([0.5, null, expect.closeTo(-0.1), null, null]);
        expect(growth).toEqual({ month: 0, change: 0.5 });
        expect(current).toBe(3);
    });

    it('stands an empty place', () => {
        expect(compare({}, '2026-12-23')).toMatchObject({ year: 2026, previous: null, total: 0, average: null, best: null, same: null, growth: null });
    });
});
