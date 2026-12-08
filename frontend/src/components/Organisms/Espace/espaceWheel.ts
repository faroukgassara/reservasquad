import { useEffect, useRef, useState } from 'react';

export const WHEEL_QUERY_KEY = ['espace-wheel'] as const;

/** "23h15" or "15 min", counting down; calls `onElapsed` once the wait is over. */
export function useWheelCountdown(until: string | null, onElapsed: () => void): string | null {
    const [now, setNow] = useState(() => Date.now());
    const elapsed = useRef(onElapsed);

    useEffect(() => {
        elapsed.current = onElapsed;
    });

    useEffect(() => {
        if (!until) return;
        const tick = () => {
            setNow(Date.now());
            if (Date.now() >= new Date(until).getTime()) elapsed.current?.();
        };
        tick();
        const timer = window.setInterval(tick, 10_000);
        return () => window.clearInterval(timer);
    }, [until]);

    if (!until) return null;
    const minutes = Math.max(1, Math.ceil((new Date(until).getTime() - now) / 60_000));
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours}h${String(minutes % 60).padStart(2, '0')}` : `${minutes} min`;
}
