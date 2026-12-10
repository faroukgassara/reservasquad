'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import {
    dateFromKey,
    fetchStudentCalendar,
    formatRanges,
    ltrHours,
    monthRange,
    OPENING_STUDENT_KEY,
    tunisTodayKey,
    type StudentCalendarView,
} from '@/lib/opening-calendar-api';
import { useOpeningHoursFormat } from './espaceOpeningHours';

/** The next change, within 3 days: "Fermé le vendredi 11 déc. · Aïd" or "À partir du lundi 7 déc. : horaires Ramadan". */
export function useNoticeText() {
    const t = useTranslations('espace.infos');
    const { longDate } = useOpeningHoursFormat();
    return (change: NonNullable<StudentCalendarView['nextChange']>) => {
        if (change.closed) {
            const closed = t('noticeClosure', { date: longDate(change.date) });
            return change.note ? `${closed} · ${change.note}` : closed;
        }
        const text = t('noticeSchedule', { date: longDate(change.date), name: change.scheduleName });
        return change.note ? `${text} · ${change.note}` : text;
    };
}

/** The current month as the student space asks for it (shared by the card and the Infos page). */
export function currentMonthRange() {
    return monthRange(dateFromKey(tunisTodayKey()));
}

/** Presentational card, also used by previews. */
export function EspaceOpeningHoursCardView({ view }: Readonly<{ view: StudentCalendarView }>) {
    const t = useTranslations('espace.infos');
    const { longDate } = useOpeningHoursFormat();
    const notice = useNoticeText();
    const today = view.today;
    if (!view.configured || !today) return null;

    const open = !today.closed;
    const detail = open ? formatRanges(today.ranges) : today.note;
    const period = view.period && !view.period.closed ? view.period : null;

    return (
        <Link
            href={Routes.Espace.infos}
            id="espace-home-hours"
            className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 transition-colors hover:border-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 tablet:px-5"
        >
            <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                    open ? 'bg-success-50' : 'bg-danger-50'
                }`}
            >
                <Icon
                    name={IconComponentsEnum.clock}
                    size={ESize.md}
                    color={open ? 'text-success-600' : 'text-danger-600'}
                />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className={`text-sm font-bold ${open ? 'text-success-700' : 'text-danger-700'}`}>
                        {open ? t('openToday') : t('closedToday')}
                    </span>
                    {detail ? (
                        <span dir={open ? 'ltr' : undefined} className="text-sm font-semibold tabular-nums text-gray-900">
                            {detail}
                        </span>
                    ) : null}
                </span>
                {!open && view.nextOpen ? (
                    <span className="block text-xs text-gray-600">
                        {t('reopens', { date: longDate(view.nextOpen.date), hours: ltrHours(view.nextOpen.ranges) })}
                    </span>
                ) : null}
                {period ? (
                    <span className="block truncate text-xs text-gray-500">
                        {t('periodLine', { name: period.scheduleName, date: longDate(period.endDate) })}
                    </span>
                ) : null}
                {view.nextChange ? (
                    <span className="mt-0.5 block text-xs font-semibold text-accent-700">{notice(view.nextChange)}</span>
                ) : null}
            </span>
            <Icon
                name={IconComponentsEnum.chevronRight}
                size={ESize.sm}
                color="text-gray-400"
                className="shrink-0 rtl:rotate-180"
            />
        </Link>
    );
}

/** Home entry to the hours. Shows nothing until the admin has set them up. */
export default function EspaceOpeningHoursCard() {
    const { from, to } = currentMonthRange();
    const { data } = useQuery({
        queryKey: [...OPENING_STUDENT_KEY, from, to],
        queryFn: () => fetchStudentCalendar(from, to),
        retry: false,
    });
    if (!data) return null;
    return <EspaceOpeningHoursCardView view={data} />;
}
