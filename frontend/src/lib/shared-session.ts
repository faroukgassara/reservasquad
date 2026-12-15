import { getSession } from 'next-auth/react';
import type { Session } from 'next-auth';

/** Shorter than the 60 s margin kept before a token expires (see auth.ts), so a held token is still valid. */
const HOLD_MS = 45_000;

let held: { at: number; session: Promise<Session | null> } | null = null;

/** Forgets the session in hand: the next call asks for it again. */
export function forgetSession(): void {
    held = null;
}

/**
 * The signed-in user's session for calls to the API. Reading it is a request of its own, so calls made
 * close together share one answer. Other tabs are not told: they would each ask again for nothing.
 */
export function sharedSession(): Promise<Session | null> {
    if (held && Date.now() - held.at < HOLD_MS) return held.session;

    const current = { at: Date.now(), session: getSession({ broadcast: false }) };
    held = current;
    const drop = () => {
        if (held === current) held = null;
    };
    // Signed out, offline or waiting for a new token: never kept.
    current.session.then((session) => {
        if (!session?.accessToken || session.error || session.refreshPending) drop();
    }, drop);
    return current.session;
}
