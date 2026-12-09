'use client';

import { useCallback, useEffect, useRef } from 'react';

const FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

// Open dialogs, the topmost last: only that one answers the keyboard.
const openDialogs: HTMLElement[] = [];

// What had focus lately, so a closing dialog can give it back to whatever opened it.
const recentFocus: HTMLElement[] = [];

if (typeof document !== 'undefined') {
    document.addEventListener(
        'focusin',
        (event) => {
            if (!(event.target instanceof HTMLElement)) return;
            recentFocus.push(event.target);
            if (recentFocus.length > 20) recentFocus.shift();
        },
        true,
    );
}

function focusables(node: HTMLElement): HTMLElement[] {
    return Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
}

/**
 * Keyboard behaviour of a dialog: focus moves in, Tab stays in, Escape dismisses, focus goes back on close.
 * Put the returned ref on the dialog panel. Leave `onEscape` out when the dialog must not be dismissed.
 * A popover opened from inside (portalled elsewhere) marks itself with `data-floating`, and calls
 * `preventDefault` on the Escape it consumes.
 */
export function useDialog(onEscape?: () => void) {
    const escapeRef = useRef(onEscape);
    useEffect(() => {
        escapeRef.current = onEscape;
    });

    return useCallback((node: HTMLElement | null) => {
        if (!node) return undefined;

        const opener = [...recentFocus].reverse().find((el) => el.isConnected && !node.contains(el));
        openDialogs.push(node);
        if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
        if (!node.contains(document.activeElement)) node.focus({ preventScroll: true });

        const onKeyDown = (event: KeyboardEvent) => {
            if (openDialogs[openDialogs.length - 1] !== node) return;

            if (event.key === 'Escape') {
                if (event.defaultPrevented || !escapeRef.current) return;
                event.preventDefault();
                escapeRef.current();
                return;
            }
            if (event.key !== 'Tab') return;

            const items = focusables(node);
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            if (active instanceof Element && !node.contains(active) && active.closest('[data-floating]')) return;

            let next: HTMLElement | undefined;
            if (!node.contains(active)) next = event.shiftKey ? last : first;
            else if (event.shiftKey && (active === first || active === node)) next = last;
            else if (!event.shiftKey && active === last) next = first;
            if (!next && items.length > 0) return;

            event.preventDefault();
            (next ?? node).focus();
        };
        // On `window`, so listeners on `document` (popovers) get the Escape first.
        window.addEventListener('keydown', onKeyDown);

        return () => {
            window.removeEventListener('keydown', onKeyDown);
            openDialogs.splice(openDialogs.lastIndexOf(node), 1);
            queueMicrotask(() => {
                // Still open: React re-attached the same ref.
                if (openDialogs.includes(node)) return;
                const active = document.activeElement;
                if (!active || active === document.body || node.contains(active)) {
                    if (opener?.isConnected) opener.focus({ preventScroll: true });
                }
            });
        };
    }, []);
}
