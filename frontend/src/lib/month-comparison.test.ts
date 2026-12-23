import { describe, expect, it } from 'vitest';
import { monthComparison } from './month-comparison';

/** Without the invisible marks and special spaces. */
const plain = (text?: string) => text?.replace(/[\u2066\u2069]/g, '').replace(/\s/g, ' ');

describe('the month beside the same days of an earlier one', () => {
    const month = { until: '2026-12-20', income: 150, before: { from: '2026-11-01', until: '2026-11-20', income: 200 } };

    it('names the days that are compared', () => {
        expect(monthComparison(month, 'fr')?.days).toBe('1–20 novembre');
        expect(plain(monthComparison(month, 'en')?.days)).toBe('1 – 20 November');
    });

    it('rounds the change and gives it a sign', () => {
        const change = (income: number) => plain(monthComparison({ ...month, income }, 'fr')?.change);
        expect([150, 230.4, 200, 0].map(change)).toEqual(['−25 %', '+15 %', '0 %', '−100 %']);
    });

    it('adds the year when it is another one', () => {
        const lastYear = { ...month, before: { from: '2025-12-01', until: '2025-12-20', income: 120 } };
        expect(monthComparison(lastYear, 'fr')?.days).toBe('1–20 décembre 2025');
    });

    it('has nothing to say without an earlier month', () => {
        expect(monthComparison({ ...month, before: null }, 'fr')).toBeNull();
        expect(monthComparison(null, 'fr')).toBeNull();
        expect(monthComparison(undefined, 'fr')).toBeNull();
    });
});
