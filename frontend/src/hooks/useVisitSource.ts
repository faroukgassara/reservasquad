import { useSyncExternalStore } from 'react';
import { rememberedSource, VISIT_SOURCE_KEY, type VisitSource } from '@/lib/visit';

let known: VisitSource | null | undefined;

function readSource(): VisitSource | null {
    if (known !== undefined) return known;
    // Storage can be refused (private browsing): the link of this visit still counts.
    let stored: string | null = null;
    try {
        stored = localStorage.getItem(VISIT_SOURCE_KEY);
    } catch {
        stored = null;
    }
    known = rememberedSource({ search: window.location.search, referrer: document.referrer, stored, now: new Date() });
    try {
        if (known) localStorage.setItem(VISIT_SOURCE_KEY, JSON.stringify(known));
    } catch {
        // Nothing to do: the source is known until the page is closed.
    }
    return known;
}

const subscribe = () => () => {};

/** What made this visitor find us ("instagram"), kept on their device. Null on the server and when nobody knows. */
export function useVisitSource(): VisitSource | null {
    return useSyncExternalStore(subscribe, readSource, () => null);
}
