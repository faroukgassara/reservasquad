'use client';

import { useEffect, useRef } from 'react';

/**
 * Digipos-style USB scanners (DP6670, etc.) act as a keyboard wedge: they type
 * the barcode/QR payload very quickly, then send Enter.
 *
 * Important: after a burst, Enter must always be swallowed — otherwise the focused
 * product button receives it and the cart does +1 instead of handling the QR.
 */

const DEFAULT_IDLE_MS = 100;
/** Minimum wedge burst length before we treat Enter as a scan (covers short product codes). */
const MIN_BURST_LENGTH = 4;
const MIN_PRODUCT_CODE_LENGTH = 4;
const CARD_UUID =
    /(?:BS-CARD:|subscription-cards\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

function isTextField(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
    return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

function scrubScannedText(target: HTMLInputElement | HTMLTextAreaElement, code: string) {
    const value = target.value;
    if (!code || !value.includes(code)) return;
    const next = value.split(code).join('');
    const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(target, next);
    else target.value = next;
    target.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Normalize wedge payload to `BS-PASS:<token>` when possible. */
export function normalizePassClaimScan(raw: string): string | null {
    const s = raw.trim();
    if (s.length < MIN_BURST_LENGTH) return null;
    if (/^BS-PASS:/i.test(s)) return s.startsWith('BS-PASS:') ? s : `BS-PASS:${s.slice(s.indexOf(':') + 1)}`;
    const labeled = s.match(/^BS[-_.\s]?PASS\s*[:./=\-]+\s*([a-f0-9]+)$/i);
    if (labeled?.[1] && labeled[1].length >= 32) return `BS-PASS:${labeled[1]}`;
    // Bare long hex only when it is clearly a claim token (not a UUID).
    if (/^[a-f0-9]{40,64}$/i.test(s)) return `BS-PASS:${s}`;
    return null;
}

/** Home membership QR → cardToken UUID (`BS-CARD:…`, public URL, or bare UUID). */
export function normalizeMembershipCardScan(raw: string): string | null {
    const s = raw.trim();
    if (s.length < 8) return null;
    if (/^BS-PASS:/i.test(s)) return null;
    const match = s.match(CARD_UUID);
    return match?.[1]?.toLowerCase() ?? null;
}

/** Manufacturer / shelf barcode or product reference typed by the HID wedge. */
export function normalizeProductCodeScan(raw: string): string | null {
    const s = raw.trim();
    if (s.length < MIN_PRODUCT_CODE_LENGTH) return null;
    if (/^BS-PASS:/i.test(s)) return null;
    if (/^BS-CARD:/i.test(s)) return null;
    if (/^https?:\/\//i.test(s)) return null;
    if (/subscription-cards\//i.test(s)) return null;
    // Bare UUIDs belong to membership cards, not product codes.
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return null;
    return s;
}

export type PosScanResult =
    | { kind: 'pass-claim'; code: string }
    | { kind: 'membership-card'; token: string }
    | { kind: 'product-code'; code: string };

export function classifyPosScan(raw: string): PosScanResult | null {
    const pass = normalizePassClaimScan(raw);
    if (pass) return { kind: 'pass-claim', code: pass };
    const card = normalizeMembershipCardScan(raw);
    if (card) return { kind: 'membership-card', token: card };
    const product = normalizeProductCodeScan(raw);
    if (product) return { kind: 'product-code', code: product };
    return null;
}

export function useHidScanner(
    onScan: (result: PosScanResult) => void,
    options: {
        enabled?: boolean;
        idleMs?: number;
        /** Fired when a scanner-like burst was swallowed but did not match a known QR. */
        onIgnoredScan?: (raw: string) => void;
    } = {},
) {
    const { enabled = true, idleMs = DEFAULT_IDLE_MS, onIgnoredScan } = options;
    const bufferRef = useRef<string>('');
    const lastKeyAtRef = useRef(0);
    const onScanRef = useRef(onScan);
    const onIgnoredRef = useRef(onIgnoredScan);
    // The latest callbacks, without listening again at every render.
    useEffect(() => {
        onScanRef.current = onScan;
        onIgnoredRef.current = onIgnoredScan;
    });

    useEffect(() => {
        if (!enabled) return;

        const reset = () => {
            bufferRef.current = '';
            lastKeyAtRef.current = 0;
        };

        const swallowEnter = (event: KeyboardEvent, raw: string) => {
            event.preventDefault();
            event.stopPropagation();
            if (isTextField(event.target)) scrubScannedText(event.target, raw);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.altKey || event.metaKey) return;

            const now = Date.now();
            if (lastKeyAtRef.current && now - lastKeyAtRef.current > idleMs) {
                bufferRef.current = '';
            }
            lastKeyAtRef.current = now;

            if (event.key === 'Enter') {
                const raw = (bufferRef.current ?? '').trim();
                reset();
                if (raw.length < MIN_BURST_LENGTH) return;

                // Always consume Enter after a wedge burst so focused product tiles don't +1.
                swallowEnter(event, raw);

                const classified = classifyPosScan(raw);
                if (classified) {
                    onScanRef.current?.(classified);
                    return;
                }
                onIgnoredRef.current?.(raw);
                return;
            }

            if (event.key.length === 1) {
                bufferRef.current = (bufferRef.current ?? '') + event.key;
            }
        };

        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [enabled, idleMs]);
}
