import { useMemo } from 'react';
import { useLocale } from 'next-intl';
import { formatTime, formatDateLong, formatWeekdayShort, formatDayMonth } from '@/lib/format';
import type { StudentRoomSlot } from '@/lib/student-api';

export function useRoomFormat() {
    const locale = useLocale();
    return useMemo(() => {
        return {
            time: (iso: string) => formatTime(iso),
            // Kept left to right, so Arabic does not swap the two hours.
            range: (startAt: string, endAt: string) => `\u2066${formatTime(startAt)} – ${formatTime(endAt)}\u2069`,
            day: (iso: string) => formatDateLong(iso, locale),
            shortDay: (date: Date) => ({ weekday: formatWeekdayShort(date, locale), day: formatDayMonth(date, locale) }),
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
