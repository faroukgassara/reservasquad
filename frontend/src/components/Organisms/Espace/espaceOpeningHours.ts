'use client';

import { useLocale } from 'next-intl';
import { useCallback } from 'react';
import { dateFromKey } from '@/lib/opening-calendar-api';
import { formatGridDay, formatDayMonth } from '@/lib/format';
import { addDays } from '@/lib/date-utils';

/** 2024-01-01 was a Monday: index 0 of every week array. */
const MONDAY = new Date(2024, 0, 1);

/** Locale-aware labels for opening-hours dates and weekdays. */
export function useOpeningHoursFormat() {
    const locale = useLocale();
    const weekdayName = useCallback(
        (weekday: number) =>
            formatGridDay(addDays(MONDAY, weekday), locale, { weekday: 'long' }),
        [locale],
    );
    const longDate = useCallback(
        (key: string) =>
            formatGridDay(dateFromKey(key), locale, { weekday: 'long', day: 'numeric', month: 'long' }),
        [locale],
    );
    const shortDate = useCallback(
        (key: string) => formatDayMonth(dateFromKey(key), locale),
        [locale],
    );
    return { weekdayName, longDate, shortDate };
}
