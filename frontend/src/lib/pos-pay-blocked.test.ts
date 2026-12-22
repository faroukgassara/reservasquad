import { describe, expect, it } from 'vitest';
import { payBlockedReason } from './pos-pay-blocked';

describe('why an order cannot be paid', () => {
    it('names the first thing to fix', () => {
        expect(payBlockedReason({ lines: [{ quantity: 2 }, { quantity: 0 }], total: 4 })).toBe('payBlockedQuantity');
        expect(payBlockedReason({ lines: [{ quantity: -1 }], total: -2 })).toBe('payBlockedTotal');
    });

    it('says nothing about an order still empty', () => {
        expect(payBlockedReason({ lines: [], total: 0 })).toBeNull();
    });

    it('lets a normal, a free and a mixed order through', () => {
        expect(payBlockedReason({ lines: [{ quantity: 1 }], total: 3.5 })).toBeNull();
        expect(payBlockedReason({ lines: [{ quantity: 1 }], total: 0 })).toBeNull();
        expect(payBlockedReason({ lines: [{ quantity: 3 }, { quantity: -1 }], total: 5 })).toBeNull();
    });
});
