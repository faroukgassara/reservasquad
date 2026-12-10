'use client';

import { useLocale } from 'next-intl';
import { useCallback } from 'react';
import { dateFromKey } from '@/lib/opening-calendar-api';

/** 2024-01-01 was a Monday: index 0 of every week array. */
const MONDAY = new Date(2024, 0, 1);

/** Locale-aware labels for opening-hours dates and weekdays. */
export function useOpeningHoursFormat() {
    const locale = useLocale();
    const weekdayName = useCallback(
        (weekday: number) =>
            new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(
                new Date(MONDAY.getFullYear(), MONDAY.getMonth(), MONDAY.getDate() + weekday),
            ),
        [locale],
    );
    const longDate = useCallback(
        (key: string) =>
            new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(
                dateFromKey(key),
            ),
        [locale],
    );
    const shortDate = useCallback(
        (key: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(dateFromKey(key)),
        [locale],
    );
    return { weekdayName, longDate, shortDate };
}
