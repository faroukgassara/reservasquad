'use client';

import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { twMerge } from 'tailwind-merge';
import { dateFromKey, keyFromDate, SCHEDULE_COLOR_CLASSES, type ScheduleColor } from '@/lib/opening-calendar-api';

export interface OpeningDayInfo {
    /** null for days on the default schedule (left plain). */
    color: ScheduleColor | null;
    note: string | null;
    closed: boolean;
}

interface IOpeningMonthGrid {
    /** Any date in the month to show. */
    month: Date;
    todayKey: string;
    dayInfo: (key: string) => OpeningDayInfo;
    /** Highlighted range (admin selection or the student's tapped day). */
    selected?: { from: string; to: string } | null;
    /** Days the viewer cannot pick (e.g. outside the months students may see). */
    isDisabled?: (key: string) => boolean;
    onDayClick?: (key: string, event: React.MouseEvent) => void;
    onDayPointerDown?: (key: string, event: React.PointerEvent) => void;
    onDayPointerEnter?: (key: string) => void;
}

/** 2024-01-01 was a Monday. */
const MONDAY = new Date(2024, 0, 1);

/** One month, Monday first, each day filled with its schedule's color. Used by students and the admin. */
export default function OpeningMonthGrid({
    month,
    todayKey,
    dayInfo,
    selected,
    isDisabled,
    onDayClick,
    onDayPointerDown,
    onDayPointerEnter,
}: Readonly<IOpeningMonthGrid>) {
    const locale = useLocale();
    const headers = useMemo(() => {
        const format = new Intl.DateTimeFormat(locale, { weekday: 'short' });
        return Array.from({ length: 7 }, (_, i) =>
            format.format(new Date(MONDAY.getFullYear(), MONDAY.getMonth(), MONDAY.getDate() + i)),
        );
    }, [locale]);
    const cells = useMemo(() => {
        const first = new Date(month.getFullYear(), month.getMonth(), 1);
        const lead = (first.getDay() + 6) % 7;
        const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        const list: (string | null)[] = Array.from({ length: lead }, () => null);
        for (let day = 1; day <= count; day += 1) list.push(keyFromDate(new Date(month.getFullYear(), month.getMonth(), day)));
        while (list.length % 7 !== 0) list.push(null);
        return list;
    }, [month]);
    const interactive = Boolean(onDayClick || onDayPointerDown);
    const fullDate = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }), [locale]);

    return (
        <div className="select-none">
            <div className="grid grid-cols-7 gap-1 pb-1">
                {headers.map((label) => (
                    <span key={label} className="truncate text-center text-xs font-semibold capitalize text-gray-500">
                        {label}
                    </span>
                ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
                {cells.map((key, index) => {
                    if (!key) return <span key={`blank-${index}`} aria-hidden />;
                    const info = dayInfo(key);
                    const isToday = key === todayKey;
                    const isSelected = Boolean(selected && key >= selected.from && key <= selected.to);
                    const disabled = isDisabled?.(key) ?? false;
                    const label = [fullDate.format(dateFromKey(key)), info.note].filter(Boolean).join(' · ');
                    const className = twMerge(
                        'relative flex min-h-11 flex-col items-start justify-between rounded-lg border border-transparent p-1 text-start tablet:min-h-16 tablet:p-1.5',
                        info.color ? SCHEDULE_COLOR_CLASSES[info.color].cell : 'bg-white border-gray-100',
                        isToday && 'outline-2 outline-offset-1 outline-primary-500',
                        isSelected && 'ring-2 ring-primary-500 ring-inset',
                        disabled && 'opacity-40',
                        interactive && !disabled && 'cursor-pointer hover:brightness-95',
                    );
                    const body = (
                        <>
                            <span
                                className={twMerge(
                                    'text-xs font-semibold tabular-nums text-gray-900 tablet:text-sm',
                                    info.closed && 'text-danger-700 line-through decoration-1',
                                )}
                            >
                                {dateNumber(key)}
                            </span>
                            {info.note ? (
                                <>
                                    <span className="hidden w-full truncate text-[11px] font-medium leading-tight text-gray-700 tablet:block">
                                        {info.note}
                                    </span>
                                    <span aria-hidden className="size-1.5 rounded-full bg-gray-700 tablet:hidden" />
                                </>
                            ) : null}
                        </>
                    );
                    if (!interactive) {
                        return (
                            <div key={key} aria-label={label} className={className}>
                                {body}
                            </div>
                        );
                    }
                    return (
                        <button
                            key={key}
                            type="button"
                            aria-label={label}
                            aria-pressed={isSelected}
                            aria-current={isToday ? 'date' : undefined}
                            disabled={disabled}
                            className={className}
                            onClick={(event) => onDayClick?.(key, event)}
                            onPointerDown={(event) => onDayPointerDown?.(key, event)}
                            onPointerEnter={() => onDayPointerEnter?.(key)}
                        >
                            {body}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

const dateNumber = (key: string) => Number(key.slice(8, 10));
