import { useEffect, useRef } from 'react';

/** Demi-journée (JOUR), 08:00–15:00: one morning, not a "7 J Demi-journée" membership nor the night one. */
export function isDemiJourName(name: string): boolean {
    const n = name
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase();
    return n.includes('demi') && !n.includes('nuit') && !/\b\d+\s*j\b/.test(n);
}

/** The server's refusals about the JOUR hours, as a key of `espace.enter` or the till's texts. */
export function morningPassError(message: string): 'jourEnded' | 'jourNotOpen' | null {
    if (/JOUR pass ended/.test(message)) return 'jourEnded';
    if (/JOUR pass starts/.test(message)) return 'jourNotOpen';
    return null;
}

const tunisClock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' });

/** Tunis time of day, whatever the phone's own time zone. */
export const passClosingTime = (closesAt: string) => tunisClock.format(new Date(closesAt));

/** Asks the server again when a pass reaches its closing time, so an open screen does not keep it alive. */
export function usePassClosing(closesAt: string | null | undefined, refresh: () => void) {
    const latest = useRef<() => void>(refresh) as { current: () => void };
    useEffect(() => {
        latest.current = refresh;
    });
    useEffect(() => {
        if (!closesAt) return;
        let retry: ReturnType<typeof setInterval> | undefined;
        const timer = setTimeout(
            () => {
                latest.current();
                // A phone clock running ahead asks too early: again until the server agrees.
                retry = setInterval(() => latest.current(), 30_000);
            },
            Math.max(0, new Date(closesAt).getTime() - Date.now()) + 500,
        );
        return () => {
            clearTimeout(timer);
            clearInterval(retry);
        };
    }, [closesAt]);
}
