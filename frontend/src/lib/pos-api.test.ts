import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseAmount } from './amount';
import { formatMoney } from './format';
import { posProductMatchesCode, round3, subscriptionDisplayStatus, subscriptionEndDate } from './pos-api';
import { applyNumpadKey, parseNumpadBuffer } from './pos-numpad';

const type = (keys: string[], start = '') => keys.reduce((buffer, key) => applyNumpadKey(buffer, key, false), start);

describe('amounts', () => {
    it('reads a comma or a point', () => {
        expect(parseAmount('12,5')).toBe(12.5);
        expect(parseAmount(' 1 250.750 ')).toBe(1250.75);
        expect(parseAmount('')).toBeNaN();
        expect(parseAmount('abc')).toBeNaN();
    });

    it('shows three decimals and DT', () => {
        expect(formatMoney(20877.63)).toBe('20\u00A0877,630\u00A0DT');
        expect(formatMoney('0')).toBe('0,000\u00A0DT');
    });

    it('rounds to the millime', () => {
        expect(round3(0.1 + 0.2)).toBe(0.3);
    });
});

describe('till keypad', () => {
    it('types a price', () => {
        expect(type(['0', '1', '2', '.', '5', '.'])).toBe('12.5');
        expect(type(['.'])).toBe('0.');
        expect(type(['backspace'], '12')).toBe('1');
        expect(type(['+/-'], '7')).toBe('-7');
        expect(type(['+10'], '2.5')).toBe('12.5');
    });

    it('starts again after a new line is chosen', () => {
        expect(applyNumpadKey('99', '3', true)).toBe('3');
    });

    it('reads an unfinished entry as zero', () => {
        expect(['', '-', '.'].map(parseNumpadBuffer)).toEqual([0, 0, 0]);
    });
});

describe('barcodes', () => {
    it('finds a product by any of its codes', () => {
        const product = { barcode: '111', barcodes: ['111', '222'], reference: 'CAF-1' };
        expect(['222', ' caf-1 ', '333', ''].map((code) => posProductMatchesCode(product, code))).toEqual([true, true, false, false]);
    });
});

describe('pass dates', () => {
    it('counts the first day', () => {
        expect(subscriptionEndDate('2026-12-22', 1, 'DAY')).toBe('2026-12-22');
        expect(subscriptionEndDate('2026-12-22', 1, 'WEEK')).toBe('2026-12-28');
        expect(subscriptionEndDate('2026-12-22', 1, 'MONTH')).toBe('2027-01-21');
    });

    it('stays inside a short month', () => {
        expect(subscriptionEndDate('2027-01-31', 1, 'MONTH')).toBe('2027-02-27');
        expect(subscriptionEndDate('not a date', 1, 'DAY')).toBe('');
    });
});

describe('pass status', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-22T10:00:00Z'));
    });
    afterEach(() => {
        vi.useRealTimers();
    });
    const status = (endDate: string, value: 'ACTIVE' | 'DRAFT' | 'CANCELLED' = 'ACTIVE') =>
        subscriptionDisplayStatus({ status: value, endDate, duration: 1, unit: 'MONTH' });

    it('expires the day after the last day', () => {
        expect(status('2026-12-21')).toBe('EXPIRED');
        expect(status('2026-12-22')).not.toBe('EXPIRED');
    });

    it('keeps draft and cancelled whatever the date', () => {
        expect(status('2020-01-01', 'DRAFT')).toBe('DRAFT');
        expect(status('2030-01-01', 'CANCELLED')).toBe('CANCELLED');
    });
});
