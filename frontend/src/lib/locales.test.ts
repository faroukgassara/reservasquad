import { describe, expect, it } from 'vitest';
import ar from '../../locales/ar/common.json';
import en from '../../locales/en/common.json';
import fr from '../../locales/fr/common.json';

const keys = (value: unknown, path = ''): string[] =>
    value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, child]) => keys(child, path ? `${path}.${key}` : key))
        : [path];

describe('translations', () => {
    const french = keys(fr).sort();

    it.each([
        ['English', en],
        ['Arabic', ar],
    ])('%s has the same texts as French', (_name, messages) => {
        const other = keys(messages).sort();
        expect(french.filter((key) => !other.includes(key))).toEqual([]);
        expect(other.filter((key) => !french.includes(key))).toEqual([]);
    });

    it('keeps the groups of a phone number in order in Arabic, which would write the last one first', () => {
        const numbers = JSON.stringify(ar).match(/.?\+?\d+(?: \d+){2,}.?/g) ?? [];
        expect(numbers.length).toBeGreaterThan(0);
        expect(numbers.filter((number) => !/^\u2066.*\u2069$/.test(number))).toEqual([]);
    });
});
