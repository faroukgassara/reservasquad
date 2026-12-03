'use client';

import { useEffect, useRef } from 'react';

/**
 * Digipos-style USB scanners (DP6670, etc.) act as a keyboard wedge: they type
 * the barcode/QR payload very quickly, then send Enter. This hook buffers
 * keystrokes that arrive in a short window and flushes on Enter.
 *
 * Also catches scans while focus is in the product search (or any input): human
 * typing is slow enough that the buffer resets between keys; a wedge burst is not.
 * Chrome DevTools focus still cannot be intercepted — click the caisse page first.
 */

const DEFAULT_IDLE_MS = 80;
const MIN_CODE_LENGTH = 8;

function isTextField(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
    return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

function scrubScannedText(target: HTMLInputElement | HTMLTextAreaElement, code: string) {
    const value = target.value;
    if (!value.includes(code)) return;
    const next = value.split(code).join('');
    const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(target, next);
    else target.value = next;
    target.dispatchEvent(new Event('input', { bubbles: true }));
}

export function useHidScanner(
    onScan: (code: string) => void,
    options: {
        enabled?: boolean;
        /** Only accept payloads that start with this prefix (e.g. `BS-PASS:`). */
        prefix?: string;
        idleMs?: number;
    } = {},
) {
    const { enabled = true, prefix, idleMs = DEFAULT_IDLE_MS } = options;
    const bufferRef = useRef<string>('');
    const lastKeyAtRef = useRef(0);
    const onScanRef = useRef(onScan);
    onScanRef.current = onScan;

    useEffect(() => {
        if (!enabled) return;

        const reset = () => {
            bufferRef.current = '';
            lastKeyAtRef.current = 0;
        };

        const flush = (event: KeyboardEvent, code: string) => {
            reset();
            event.preventDefault();
            event.stopPropagation();
            if (isTextField(event.target)) scrubScannedText(event.target, code);
            onScanRef.current?.(code);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.altKey || event.metaKey) return;

            const now = Date.now();
            if (lastKeyAtRef.current && now - lastKeyAtRef.current > idleMs) {
                bufferRef.current = '';
            }
            lastKeyAtRef.current = now;

            if (event.key === 'Enter') {
                const code = (bufferRef.current ?? '').trim();
                const isScan =
                    code.length >= MIN_CODE_LENGTH && (!prefix || code.startsWith(prefix));
                if (isScan) flush(event, code);
                else reset();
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
