'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import OpeningMonthGrid, { type OpeningDayInfo } from '@/components/Organisms/OpeningCalendar/OpeningMonthGrid';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { COMPANY } from '@/lib/pos-api';
import {
    dateFromKey,
    fetchStudentCalendar,
    formatRanges,
    ltrHours,
    monthRange,
    OPENING_STUDENT_KEY,
    SCHEDULE_COLOR_CLASSES,
    tunisTodayKey,
    type ResolvedDate,
    type ScheduleDef,
    type StudentCalendarView,
} from '@/lib/opening-calendar-api';
import { useNoticeText } from './EspaceOpeningHoursCard';
import { useOpeningHoursFormat } from './espaceOpeningHours';

/** Students may look from the current month up to this many months ahead. */
const MONTHS_AHEAD = 3;

function Section({ title, aside, children }: Readonly<{ title: string; aside?: ReactNode; children: ReactNode }>) {
    return (
        <section className="rounded-2xl border border-gray-200 bg-white">
            <div className="flex min-h-12 items-center justify-between gap-3 border-b border-gray-100 px-4 py-2">
                <h2 className="text-sm font-bold text-gray-900">{title}</h2>
                {aside}
            </div>
            {children}
        </section>
    );
}

function ScheduleSwatch({ schedule }: Readonly<{ schedule: ScheduleDef }>) {
    // The default schedule is left plain in the grid, so its swatch is plain too.
    const fill = schedule.isDefault ? 'border border-gray-300 bg-white' : SCHEDULE_COLOR_CLASSES[schedule.color].dot;
    return <span aria-hidden className={`size-3 shrink-0 rounded ${fill}`} />;
}

function Hours({ day, closedLabel }: Readonly<{ day: ResolvedDate; closedLabel: string }>) {
    if (day.closed) return <span className="text-sm font-semibold text-danger-600">{closedLabel}</span>;
    // One range per line, so split hours never break in the middle of a range.
    return (
        <span dir="ltr" className="flex shrink-0 flex-col items-end text-sm font-semibold tabular-nums text-gray-900">
            {day.ranges.map((range) => (
                <span key={range.opens} className="whitespace-nowrap">
                    {formatRanges([range])}
                </span>
            ))}
        </span>
    );
}

interface IEspaceOpeningHoursInfoView {
    view: StudentCalendarView;
    month: Date;
    todayKey: string;
    canPrev: boolean;
    canNext: boolean;
    onMonthChange: (step: -1 | 1) => void;
    /** True while the next month is loading (the previous one stays on screen). */
    loadingMonth?: boolean;
}

/** Presentational view, also used by previews. */
export function EspaceOpeningHoursInfoView({
    view,
    month,
    todayKey,
    canPrev,
    canNext,
    onMonthChange,
    loadingMonth = false,
}: Readonly<IEspaceOpeningHoursInfoView>) {
    const t = useTranslations('espace.infos');
    const locale = useLocale();
    const { longDate } = useOpeningHoursFormat();
    const notice = useNoticeText();
    const [picked, setPicked] = useState<string | null>(null);

    const byKey = useMemo(() => new Map(view.days.map((day) => [day.date, day])), [view.days]);
    const scheduleOf = useMemo(() => new Map(view.schedules.map((s) => [s.id, s])), [view.schedules]);
    const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);
    // The tapped day, else today when it is in the shown month, else the 1st.
    const selectedKey = picked && byKey.has(picked) ? picked : byKey.has(todayKey) ? todayKey : (view.days[0]?.date ?? null);
    const selected = selectedKey ? byKey.get(selectedKey) : undefined;
    const selectedSchedule = selected ? scheduleOf.get(selected.scheduleId) : undefined;

    const dayInfo = (key: string): OpeningDayInfo => {
        const day = byKey.get(key);
        const schedule = day ? scheduleOf.get(day.scheduleId) : undefined;
        if (!day) return { color: null, note: null, closed: false };
        return { color: schedule && !schedule.isDefault ? schedule.color : null, note: day.note, closed: day.closed };
    };

    const today = view.today;
    const open = today ? !today.closed : false;
    const period = view.period && !view.period.closed ? view.period : null;

    const links = [
        COMPANY.instagramUrl ? { href: COMPANY.instagramUrl, label: 'Instagram', icon: IconComponentsEnum.instagram } : null,
        COMPANY.facebookUrl ? { href: COMPANY.facebookUrl, label: 'Facebook', icon: IconComponentsEnum.facebook } : null,
        { href: COMPANY.website, label: t('website'), icon: IconComponentsEnum.home },
    ].filter((link) => link !== null);

    const navButton = (step: -1 | 1, enabled: boolean, label: string, icon: IconComponentsEnum) => (
        <button
            type="button"
            onClick={() => onMonthChange(step)}
            disabled={!enabled}
            aria-label={label}
            className="flex size-11 items-center justify-center rounded-xl text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-30"
        >
            <Icon name={icon} size={ESize.sm} color="text-gray-700" className="rtl:rotate-180" />
        </button>
    );

    return (
        <div className="space-y-4">
            {view.configured && today ? (
                <>
                    <section
                        id="espace-infos-today"
                        className={`rounded-2xl border px-4 py-3.5 ${open ? 'border-success-200 bg-success-25' : 'border-danger-200 bg-danger-25'}`}
                    >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <span className={`text-base font-bold ${open ? 'text-success-700' : 'text-danger-700'}`}>
                                {open ? t('openToday') : t('closedToday')}
                            </span>
                            {open ? (
                                <span dir="ltr" className="text-base font-bold tabular-nums text-gray-900">
                                    {formatRanges(today.ranges)}
                                </span>
                            ) : today.note ? (
                                <span className="text-sm font-semibold text-gray-900">{today.note}</span>
                            ) : null}
                        </div>
                        {!open && view.nextOpen ? (
                            <p className="mt-1 text-sm font-medium text-gray-800">
                                {t('reopens', { date: longDate(view.nextOpen.date), hours: ltrHours(view.nextOpen.ranges) })}
                            </p>
                        ) : null}
                        {period ? (
                            <p className="mt-1 text-sm text-gray-700">
                                {t('periodLine', {
                                    name: period.note ? `${period.scheduleName} · ${period.note}` : period.scheduleName,
                                    date: longDate(period.endDate),
                                })}
                            </p>
                        ) : null}
                        {view.nextChange ? (
                            <p className="mt-1 text-sm font-semibold text-accent-700">{notice(view.nextChange)}</p>
                        ) : null}
                    </section>

                    <Section
                        title={t('calendar')}
                        aside={
                            <div className="flex items-center gap-1">
                                {navButton(-1, canPrev, t('previousMonth'), IconComponentsEnum.chevronLeft)}
                                <span className="min-w-28 text-center text-sm font-semibold capitalize text-gray-900">
                                    {monthLabel}
                                </span>
                                {navButton(1, canNext, t('nextMonth'), IconComponentsEnum.chevronRight)}
                            </div>
                        }
                    >
                        <div className={`p-2 transition-opacity tablet:p-3 ${loadingMonth ? 'opacity-60' : ''}`}>
                            <OpeningMonthGrid
                                month={month}
                                todayKey={todayKey}
                                dayInfo={dayInfo}
                                selected={selectedKey ? { from: selectedKey, to: selectedKey } : null}
                                isDisabled={(key) => !byKey.has(key)}
                                onDayClick={(key) => setPicked(key)}
                            />
                        </div>

                        {selected ? (
                            <div id="espace-infos-day" className="flex items-start justify-between gap-3 border-t border-gray-100 px-4 py-3" aria-live="polite">
                                <div className="min-w-0">
                                    <p className="text-sm font-bold capitalize text-gray-900">{longDate(selected.date)}</p>
                                    {selectedSchedule ? (
                                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-600">
                                            <ScheduleSwatch schedule={selectedSchedule} />
                                            <span className="truncate">
                                                {selected.note ? `${selectedSchedule.name} · ${selected.note}` : selectedSchedule.name}
                                            </span>
                                        </p>
                                    ) : null}
                                </div>
                                <Hours day={selected} closedLabel={t('closed')} />
                            </div>
                        ) : null}

                        {view.schedules.length > 1 ? (
                            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-gray-100 px-4 py-3" aria-label={t('legend')}>
                                {view.schedules.map((schedule) => (
                                    <li key={schedule.id} className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
                                        <ScheduleSwatch schedule={schedule} />
                                        {schedule.name}
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                    </Section>
                </>
            ) : null}

            <Section title={t('followUs')}>
                <div className="grid grid-cols-1 gap-2 p-3 tablet:grid-cols-3">
                    {links.map((link) => (
                        <a
                            key={link.href}
                            href={link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-11 items-center gap-2.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-300 hover:bg-gray-50"
                        >
                            <Icon name={link.icon} size={ESize.sm} color="text-primary-600" />
                            {link.label}
                        </a>
                    ))}
                </div>
                <div className="space-y-1 border-t border-gray-100 px-4 py-3 text-sm text-gray-700">
                    <a href={`tel:${COMPANY.phone}`} dir="ltr" className="block font-semibold text-primary-700 tabular-nums">
                        {COMPANY.phone}
                    </a>
                    <p>
                        {COMPANY.addressLine}, {COMPANY.city}
                    </p>
                </div>
            </Section>
        </div>
    );
}

/** Hours (today, the current period, a colored month calendar) and the contact links of the place. */
export default function EspaceOpeningHoursInfo() {
    const todayKey = tunisTodayKey();
    const firstMonth = useMemo(() => {
        const today = dateFromKey(todayKey);
        return new Date(today.getFullYear(), today.getMonth(), 1);
    }, [todayKey]);
    const [offset, setOffset] = useState(0);
    const month = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1);
    const { from, to } = monthRange(month);
    const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
        queryKey: [...OPENING_STUDENT_KEY, from, to],
        queryFn: () => fetchStudentCalendar(from, to),
        placeholderData: keepPreviousData,
    });

    if (isLoading) return <Skeleton className="h-96 w-full rounded-2xl" />;
    if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;
    return (
        <EspaceOpeningHoursInfoView
            view={data}
            // While the next month loads, keep showing the month the data belongs to.
            month={isPlaceholderData ? dateFromKey(data.days[0]?.date ?? from) : month}
            todayKey={todayKey}
            canPrev={offset > 0}
            canNext={offset < MONTHS_AHEAD}
            onMonthChange={(step) => setOffset((value) => Math.min(MONTHS_AHEAD, Math.max(0, value + step)))}
            loadingMonth={isPlaceholderData}
        />
    );
}
