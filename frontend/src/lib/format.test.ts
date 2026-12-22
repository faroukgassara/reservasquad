import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    formatDate,
    formatDateNumeric,
    formatDateTimeNumeric,
    formatDayLabel,
    formatMoney,
    formatPercent,
    formatTime,
    fromTunisInput,
    monthName,
    toTunisClock,
    toTunisInput,
    tunisTodayKey,
} from './format';
import { toIsoDateKey } from './date-utils';

/** The device can be set to any time zone: what people read must not change. */
describe.each(['Africa/Tunis', 'America/New_York', 'Asia/Dubai', 'UTC'])('on a device set to %s', (zone) => {
    const original = process.env.TZ;
    const use = () => {
        process.env.TZ = zone;
    };
    afterEach(() => {
        process.env.TZ = original;
        vi.useRealTimers();
    });

    it('shows a stored moment in Tunis time', () => {
        use();
        expect(formatDateTimeNumeric('2026-12-02T23:30:00.000Z')).toBe('03/12/2026 00:30');
        expect(formatTime('2026-12-02T13:05:00.000Z')).toBe('14:05');
    });

    it('keeps the day of a stored day', () => {
        use();
        expect(formatDateNumeric('2026-12-02T00:00:00.000Z')).toBe('02/12/2026');
        expect(formatDateNumeric('2026-12-02')).toBe('02/12/2026');
    });

    it('keeps the day of a calendar cell', () => {
        use();
        expect(formatDayLabel(new Date(2026, 11, 2), 'fr')).toBe('mer. 2 déc.');
        expect(toIsoDateKey(new Date(2026, 11, 2))).toBe('2026-12-02');
    });

    it('reads a form as Tunis time and shows it back unchanged', () => {
        use();
        expect(fromTunisInput('2026-07-15T09:00').toISOString()).toBe('2026-07-15T08:00:00.000Z');
        expect(toTunisInput('2026-07-15T08:00:00.000Z')).toBe('2026-07-15T09:00');
        expect(formatDateTimeNumeric('2026-07-15T09:00')).toBe('15/07/2026 09:00');
    });

    it('places a late booking on the Tunis day', () => {
        use();
        const clock = toTunisClock('2026-12-02T23:30:00.000Z');
        expect([clock.getDate(), clock.getHours()]).toEqual([3, 0]);
    });

    it('knows today in Tunis', () => {
        use();
        vi.useFakeTimers({ now: new Date('2026-12-02T23:30:00.000Z') });
        expect(tunisTodayKey()).toBe('2026-12-03');
    });
});

describe('format', () => {
    it('writes dates in the three languages, day first', () => {
        const value = '2026-01-05T10:00:00.000Z';
        expect(formatDate(value, 'fr')).toBe('5 janv. 2026');
        expect(formatDate(value, 'en')).toBe('5 Jan 2026');
        expect(formatDate(value, 'ar')).toMatch(/^5 جانفي/);
        expect(monthName(2, 'ar')).toBe('فيفري');
    });

    it('is empty for a missing or invalid value', () => {
        expect(formatDateNumeric(null)).toBe('');
        expect(formatDateTimeNumeric('')).toBe('');
        expect(formatDate('not a date', 'fr')).toBe('');
    });

    it('writes amounts to the millime', () => {
        expect(formatMoney(20877.63)).toBe('20\u00A0877,630\u00A0DT');
        expect(formatMoney('2.5')).toBe('2,500\u00A0DT');
        expect(formatPercent(12.5)).toBe('12,5 %');
    });
});
