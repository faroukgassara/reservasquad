export type PayBlockedReason = 'payBlockedQuantity' | 'payBlockedTotal';

/** Why the current order cannot be paid yet, as a key under `pos.register`. Null when it can, or when it is still empty. */
export function payBlockedReason(cart: { lines: readonly { quantity: number }[]; total: number }): PayBlockedReason | null {
    if (cart.lines.some((line) => line.quantity === 0)) return 'payBlockedQuantity';
    if (cart.total < 0) return 'payBlockedTotal';
    return null;
}
