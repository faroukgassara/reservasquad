'use client';

import { useEffect, useRef } from 'react';

/**
 * Digipos-style USB scanners (DP6670, etc.) act as a keyboard wedge: they type
 * the barcode/QR payload very quickly, then send Enter. This hook buffers
 * keystrokes that arrive in a short window and flushes on Enter.
 *
 * Ignores input while the user is typing in a real text field (except our
 * optional capture target), so cashiers can still use search boxes normally.
 */

const DEFAULT_IDLE_MS = 50;
const MIN_CODE_LENGTH = 8;

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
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

        const flush = () => {
            const code = (bufferRef.current ?? '').trim();
            reset();
            if (code.length < MIN_CODE_LENGTH) return;
            if (prefix && !code.startsWith(prefix)) return;
            onScanRef.current?.(code);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.altKey || event.metaKey) return;
            if (isEditableTarget(event.target)) return;

            const now = Date.now();
            if (lastKeyAtRef.current && now - lastKeyAtRef.current > idleMs) {
                bufferRef.current = '';
            }
            lastKeyAtRef.current = now;

            if (event.key === 'Enter') {
                if ((bufferRef.current ?? '').length >= MIN_CODE_LENGTH) {
                    event.preventDefault();
                    flush();
                } else {
                    reset();
                }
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
