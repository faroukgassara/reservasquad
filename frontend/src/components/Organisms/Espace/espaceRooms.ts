import { useMemo } from 'react';
import { useLocale } from 'next-intl';
import { dayFirstLocale } from '@/lib/date-utils';
import type { StudentRoomSlot } from '@/lib/student-api';

/** Rooms are in Tunis: their hours read the same on a phone set to another time zone. */
const timeZone = 'Africa/Tunis';

export function useRoomFormat() {
    const locale = useLocale();
    return useMemo(() => {
        const dates = dayFirstLocale(locale);
        const clock = new Intl.DateTimeFormat('fr-FR', { timeZone, hour: '2-digit', minute: '2-digit' });
        const long = new Intl.DateTimeFormat(dates, { timeZone, weekday: 'long', day: 'numeric', month: 'long' });
        const weekday = new Intl.DateTimeFormat(dates, { weekday: 'short' });
        const dayMonth = new Intl.DateTimeFormat(dates, { day: 'numeric', month: 'short' });
        const time = (iso: string) => clock.format(new Date(iso));
        return {
            time,
            // Kept left to right, so Arabic does not swap the two hours.
            range: (startAt: string, endAt: string) => `\u2066${time(startAt)} – ${time(endAt)}\u2069`,
            day: (iso: string) => long.format(new Date(iso)),
            shortDay: (date: Date) => ({ weekday: weekday.format(date), day: dayMonth.format(date) }),
        };
    }, [locale]);
}

/**
 * The hours chosen after a tap. Hours stay in a row: a tap next to the choice extends it, a tap at
 * either end removes that hour, and any other tap starts again there. Null when the limit is reached.
 */
export function selectSlot(
    slots: StudentRoomSlot[],
    picked: string[],
    startAt: string,
    maxHours: number,
): string[] | null {
    const slot = slots.find((item) => item.startAt === startAt);
    if (!slot?.free) return picked;
    const chosen = slots.filter((item) => picked.includes(item.startAt));
    const first = chosen[0];
    const last = chosen[chosen.length - 1];
    const keys = chosen.map((item) => item.startAt);
    if (!first || !last) return [startAt];
    if (startAt === first.startAt) return keys.slice(1);
    if (startAt === last.startAt) return keys.slice(0, -1);
    const before = slot.endAt === first.startAt;
    if (!before && slot.startAt !== last.endAt) return [startAt];
    if (keys.length >= maxHours) return null;
    return before ? [startAt, ...keys] : [...keys, startAt];
}
