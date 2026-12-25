import { describe, expect, it } from 'vitest';
import { existingPage } from './useExistingPage';

describe('the page to show once a list got shorter', () => {
    it('is the last one when the only line of the page was deleted', () => {
        expect(existingPage(3, 20, 10)).toBe(2);
        expect(existingPage(2, 10, 10)).toBe(1);
        expect(existingPage(5, 11, 10)).toBe(2);
    });

    it('stays the same while the page still has lines', () => {
        expect(existingPage(3, 21, 10)).toBe(3);
        expect(existingPage(1, 4, 10)).toBe(1);
    });

    it('stays the same while the list is loading, failed to load or is empty', () => {
        expect(existingPage(3, 0, 10)).toBe(3);
    });
});
