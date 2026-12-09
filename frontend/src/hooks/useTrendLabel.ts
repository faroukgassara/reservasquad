import { useCallback } from 'react';
import { useLocale } from 'next-intl';
import { dayFirstLocale } from '@/lib/date-utils';

const SERVER_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SESSION_LABEL = /^(#\d+ · )(\d{1,2}) ([A-Z][a-z]{2})$/;

/**
 * The statistics endpoints name periods in one language only. This rewrites a chart label in the
 * reader's language from its period key ("2026-03", "2026-03-14") or from "#12 · 4 Mar".
 */
export function useTrendLabel(): (key: string, label: string) => string {
    const locale = useLocale();

    return useCallback(
        (key: string, label: string) => {
            const target = locale === 'ar' ? 'ar-TN-u-nu-latn' : dayFirstLocale(locale);
            const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
                new Intl.DateTimeFormat(target, { ...options, timeZone: 'UTC' }).format(date);

            const period = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(key);
            if (period) {
                const [, year, month, day] = period;
                const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day ?? 1)));
                return format(date, day ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' });
            }

            const session = SESSION_LABEL.exec(label);
            const month = session ? SERVER_MONTHS.indexOf(session[3]) : -1;
            if (!session || month < 0) return label;
            return session[1] + format(new Date(Date.UTC(2024, month, Number(session[2]))), { day: 'numeric', month: 'short' });
        },
        [locale],
    );
}
