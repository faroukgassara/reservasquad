'use client';

import { useEffect, useEffectEvent, useRef } from 'react';

/**
 * The page to show once a list may be too short for `page` (its only line was deleted). A total of 0
 * says nothing about pages: the list is loading, failed to load, or is empty.
 */
export function existingPage(page: number, total: number, perPage: number): number {
    return total > 0 ? Math.min(page, Math.ceil(total / perPage)) : page;
}

/** Moves a list back to its last page when the one on screen no longer exists: it would look empty. */
export function useExistingPage(
    page: number,
    total: number,
    perPage: number,
    onChange?: (page: number) => void,
): number {
    const existing = existingPage(page, total, perPage);
    const pageOnScreen = useRef(page);
    const move = useEffectEvent((to: number) => onChange?.(to));
    useEffect(() => {
        // A page just opened may still show the total of its last visit: its fresh answer is on the way.
        const justOpened = pageOnScreen.current !== page;
        pageOnScreen.current = page;
        if (existing !== page && !justOpened) move(existing);
    }, [existing, page]);
    return existing;
}
