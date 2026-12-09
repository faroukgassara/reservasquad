'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { round3, toAmount, type PosClientRef, type PosProduct } from '@/lib/pos-api';

export interface PosCartLine {
    id: string;
    productId: string | null;
    saleOrderId?: string | null;
    /** The sale-order item this line pays for (one cart line per product of the order). */
    saleOrderLineId?: string | null;
    subscriptionId?: string | null;
    creditId?: string | null;
    invoiceId?: string | null;
    creditRemainder?: boolean;
    name: string;
    imageUrl: string | null;
    unitPrice: number;
    quantity: number;
    discountPct: number;
}

export interface PosCartState {
    lines: PosCartLine[];
    selectedLineId: string | null;
    client: PosClientRef | null;
    note: string;
    /** Sent with the sale: validating the same cart again can't record it twice. */
    requestId: string;
}

interface PosCartContextValue extends PosCartState {
    total: number;
    itemsCount: number;
    addProduct: (product: PosProduct) => void;
    addDocumentLine: (line: {
        saleOrderId?: string;
        subscriptionId?: string;
        creditId?: string;
        invoiceId?: string;
        creditRemainder?: boolean;
        name: string;
        amount: number;
        client: PosClientRef;
        /**
         * Settling a whole sale order: one cart line per product (e.g. "American 1 × 1,700")
         * instead of a single settlement line. Their totals must add up to `amount`.
         */
        items?: { saleOrderLineId: string; name: string; quantity: number; unitPrice: number }[];
    }) => void;
    selectLine: (id: string) => void;
    updateLine: (id: string, patch: Partial<Pick<PosCartLine, 'quantity' | 'discountPct' | 'unitPrice'>>) => void;
    removeLine: (id: string) => void;
    setClient: (client: PosClientRef | null) => void;
    setNote: (note: string) => void;
    clear: () => void;
    /** Undo of a clear: brings the removed lines back, with the number they had. */
    restore: (snapshot: PosCartState) => void;
    /** A new number for this cart: its next validation is a new sale. */
    renewRequestId: () => void;
}

/** A v4 UUID. randomUUID needs https or localhost; getRandomValues works everywhere. */
function newRequestId(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
    );
}

function emptyCart(): PosCartState {
    return { lines: [], selectedLineId: null, client: null, note: '', requestId: newRequestId() };
}

const PosCartContext = createContext<PosCartContextValue | null>(null);

export function cartLineTotal(line: Pick<PosCartLine, 'quantity' | 'unitPrice' | 'discountPct'>): number {
    return round3(line.quantity * line.unitPrice * (1 - line.discountPct / 100));
}

function storageKey(sessionId: string) {
    return `pos-cart-${sessionId}`;
}

function readStoredCart(sessionId: string): PosCartState {
    try {
        const raw = globalThis.localStorage?.getItem(storageKey(sessionId));
        if (!raw) return emptyCart();
        const parsed = JSON.parse(raw) as Partial<PosCartState>;
        return {
            lines: Array.isArray(parsed.lines)
                ? parsed.lines.filter((l) => l.productId || l.saleOrderId || l.subscriptionId || l.creditId || l.invoiceId)
                : [],
            selectedLineId: parsed.selectedLineId ?? null,
            client: parsed.client ?? null,
            note: typeof parsed.note === 'string' ? parsed.note : '',
            // Kept across reloads: a cart whose answer was lost must keep its number.
            requestId: typeof parsed.requestId === 'string' ? parsed.requestId : newRequestId(),
        };
    } catch {
        return emptyCart();
    }
}

export function PosCartProvider({ sessionId, children }: Readonly<{ sessionId: string; children: ReactNode }>) {
    const [state, setState] = useState<PosCartState>(() => readStoredCart(sessionId));
    const [loadedFor, setLoadedFor] = useState(sessionId);

    if (loadedFor !== sessionId) {
        setLoadedFor(sessionId);
        setState(readStoredCart(sessionId));
    }

    useEffect(() => {
        if (loadedFor !== sessionId) return;
        try {
            globalThis.localStorage?.setItem(storageKey(sessionId), JSON.stringify(state));
        } catch {
            // Storage full or unavailable: the cart still works in memory.
        }
    }, [loadedFor, sessionId, state]);

    const addProduct = useCallback((product: PosProduct) => {
        setState((prev) => {
            const price = toAmount(product.price);
            const existing = prev.lines.find(
                (l) => l.productId === product.id && l.unitPrice === price && l.discountPct === 0,
            );
            if (existing) {
                return {
                    ...prev,
                    selectedLineId: existing.id,
                    lines: prev.lines.map((l) =>
                        l.id === existing.id ? { ...l, quantity: round3(l.quantity + 1) } : l,
                    ),
                };
            }
            const line: PosCartLine = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                productId: product.id,
                name: product.name,
                imageUrl: product.imageUrl,
                unitPrice: price,
                quantity: 1,
                discountPct: 0,
            };
            return { ...prev, lines: [...prev.lines, line], selectedLineId: line.id };
        });
    }, []);

    const addDocumentLine = useCallback<PosCartContextValue['addDocumentLine']>(
        ({ saleOrderId, subscriptionId, creditId, invoiceId, creditRemainder, name, amount, client, items }) => {
            setState((prev) => {
                const base = {
                    productId: null,
                    saleOrderId: saleOrderId ?? null,
                    subscriptionId: subscriptionId ?? null,
                    creditId: creditId ?? null,
                    invoiceId: invoiceId ?? null,
                    creditRemainder,
                    imageUrl: null,
                    discountPct: 0,
                };
                const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const added: PosCartLine[] =
                    items && items.length > 0
                        ? items.map((item) => ({
                              ...base,
                              id: newId(),
                              saleOrderLineId: item.saleOrderLineId,
                              name: item.name,
                              unitPrice: round3(item.unitPrice),
                              quantity: item.quantity,
                          }))
                        : [{ ...base, id: newId(), name, unitPrice: round3(amount), quantity: 1 }];
                const isSameDocument = (l: PosCartLine) =>
                    (!!saleOrderId && l.saleOrderId === saleOrderId) ||
                    (!!subscriptionId && l.subscriptionId === subscriptionId) ||
                    (!!creditId && l.creditId === creditId) ||
                    (!!invoiceId && l.invoiceId === invoiceId);
                return {
                    ...prev,
                    client,
                    lines: [...prev.lines.filter((l) => !isSameDocument(l)), ...added],
                    selectedLineId: added[added.length - 1].id,
                };
            });
        },
        [],
    );

    const selectLine = useCallback((id: string) => {
        setState((prev) => ({ ...prev, selectedLineId: id }));
    }, []);

    const updateLine = useCallback<PosCartContextValue['updateLine']>((id, patch) => {
        setState((prev) => ({
            ...prev,
            lines: prev.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }));
    }, []);

    const removeLine = useCallback((id: string) => {
        setState((prev) => {
            const index = prev.lines.findIndex((l) => l.id === id);
            const lines = prev.lines.filter((l) => l.id !== id);
            const next = lines[Math.min(index, lines.length - 1)] ?? null;
            return { ...prev, lines, selectedLineId: next?.id ?? null };
        });
    }, []);

    const setClient = useCallback((client: PosClientRef | null) => {
        setState((prev) => ({ ...prev, client }));
    }, []);

    const setNote = useCallback((note: string) => {
        setState((prev) => ({ ...prev, note }));
    }, []);

    const clear = useCallback(() => setState(emptyCart()), []);

    const restore = useCallback((snapshot: PosCartState) => {
        setState((prev) => {
            if (prev.lines.length === 0) return snapshot;
            // Something was added meanwhile: keep it, and don't add the same document twice.
            const documentKey = (l: PosCartLine) => l.creditId || l.invoiceId || l.saleOrderId || l.subscriptionId;
            const present = new Set(prev.lines.map(documentKey).filter(Boolean));
            const back = snapshot.lines.filter((l) => {
                const key = documentKey(l);
                return !prev.lines.some((p) => p.id === l.id) && !(key && present.has(key));
            });
            return {
                ...prev,
                lines: [...back, ...prev.lines],
                client: prev.client ?? snapshot.client,
                note: prev.note || snapshot.note,
            };
        });
    }, []);

    const renewRequestId = useCallback(() => {
        setState((prev) => ({ ...prev, requestId: newRequestId() }));
    }, []);

    const value = useMemo<PosCartContextValue>(() => {
        const total = round3(state.lines.reduce((sum, l) => sum + cartLineTotal(l), 0));
        const itemsCount = round3(state.lines.reduce((sum, l) => sum + l.quantity, 0));
        return {
            ...state,
            total,
            itemsCount,
            addProduct,
            addDocumentLine,
            selectLine,
            updateLine,
            removeLine,
            setClient,
            setNote,
            clear,
            restore,
            renewRequestId,
        };
    }, [state, addProduct, addDocumentLine, selectLine, updateLine, removeLine, setClient, setNote, clear, restore, renewRequestId]);

    return <PosCartContext.Provider value={value}>{children}</PosCartContext.Provider>;
}

export function usePosCart(): PosCartContextValue {
    const context = useContext(PosCartContext);
    if (!context) throw new Error('usePosCart must be used inside PosCartProvider');
    return context;
}
