'use client';

import { useEffect, useRef } from 'react';

/**
 * Digipos-style USB scanners (DP6670, etc.) act as a keyboard wedge: they type
 * the barcode/QR payload very quickly, then send Enter.
 *
 * Important: after a burst, Enter must always be swallowed — otherwise the focused
 * product button receives it and the cart does +1 instead of claiming the pass.
 */

const DEFAULT_IDLE_MS = 100;
const MIN_BURST_LENGTH = 8;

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
    const hex = s.match(/[a-f0-9]{40,64}/i)?.[0];
    if (hex) return `BS-PASS:${hex}`;
    return null;
}

export function useHidScanner(
    onScan: (code: string) => void,
    options: {
        enabled?: boolean;
        /** Only accept payloads that start with this prefix (e.g. `BS-PASS:`). */
        prefix?: string;
        idleMs?: number;
        /** Fired when a scanner-like burst was swallowed but did not match a pass QR. */
        onIgnoredScan?: (raw: string) => void;
    } = {},
) {
    const { enabled = true, prefix, idleMs = DEFAULT_IDLE_MS, onIgnoredScan } = options;
    const bufferRef = useRef<string>('');
    const lastKeyAtRef = useRef(0);
    const onScanRef = useRef(onScan);
    const onIgnoredRef = useRef(onIgnoredScan);
    onScanRef.current = onScan;
    onIgnoredRef.current = onIgnoredScan;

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

                const normalized = normalizePassClaimScan(raw);
                const accepted =
                    normalized &&
                    (!prefix || normalized.startsWith(prefix) || raw.startsWith(prefix));
                if (accepted && normalized) {
                    onScanRef.current?.(normalized);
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
    }, [enabled, prefix, idleMs]);
}
