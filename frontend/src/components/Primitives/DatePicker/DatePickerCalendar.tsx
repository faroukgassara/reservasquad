'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { buildCalendarDays, formatDateValue, isSameDay, parseDateValue, weekdayLabels } from './datePicker.utils';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Label from '../Label/Label';
import { formatMonthLabel, formatGridDay } from '@/lib/format';

interface IDatePickerCalendar {
    value?: string;
    min?: string;
    max?: string;
    onChange: (value: string) => void;
    onClose?: () => void;
}

function isDateDisabled(date: Date, min?: string, max?: string): boolean {
    const minDate = parseDateValue(min);
    const maxDate = parseDateValue(max);

    if (minDate && date < minDate) return true;
    if (maxDate && date > maxDate) return true;
    return false;
}

const DatePickerCalendar = ({ value, min, max, onChange, onClose }: IDatePickerCalendar) => {
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const selectedDate = parseDateValue(value);
    const today = useMemo(() => new Date(), []);
    const [viewDate, setViewDate] = useState(() => selectedDate ?? today);
    const [prevValue, setPrevValue] = useState(value);
    if (prevValue !== value) {
        setPrevValue(value);
        if (selectedDate) setViewDate(selectedDate);
    }

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            // Consumed here, so a dialog around the calendar stays open.
            event.preventDefault();
            onClose?.();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const monthLabel = formatMonthLabel(viewDate, locale);

    const days = buildCalendarDays(viewDate);

    const dayLabel = (date: Date) =>
        formatGridDay(date, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    // The day that takes focus when the calendar opens.
    const focusDay =
        days.find(({ date }) => selectedDate && isSameDay(date, selectedDate) && !isDateDisabled(date, min, max))
        ?? days.find(({ date }) => isSameDay(date, today) && !isDateDisabled(date, min, max))
        ?? days.find(({ date, inCurrentMonth }) => inCurrentMonth && !isDateDisabled(date, min, max));

    const handleDayKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const forward = document.documentElement.dir === 'rtl' ? -1 : 1;
        const step = { ArrowRight: forward, ArrowLeft: -forward, ArrowDown: 7, ArrowUp: -7 }[event.key];
        if (!step) return;
        event.preventDefault();
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
        const next = buttons[buttons.indexOf(event.target as HTMLButtonElement) + step];
        if (next && !next.disabled) next.focus();
    };

    const handleSelect = (date: Date) => {
        if (isDateDisabled(date, min, max)) return;
        onChange(formatDateValue(date));
        onClose?.();
    };

    return (
        <div className="w-[min(100vw-1rem,18rem)] min-w-[15rem] rounded-xl border border-gray-200 bg-white p-2.5 shadow-lg sm:p-3">
            <div className="mb-3 flex items-center justify-between">
                <IconButton
                    icon={IconComponentsEnum.chevronLeft}
                    label={tCommon('previousMonth')}
                    size={ESize.sm}
                    color="text-gray-600"
                    className="size-9 rtl:-scale-x-100"
                    onClick={() => setViewDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                />
                <Label
                    variant={EVariantLabel.bodySmall}
                    color="text-gray-900"
                    className="font-semibold capitalize"
                >
                    {monthLabel}
                </Label>
                <IconButton
                    icon={IconComponentsEnum.chevronRight}
                    label={tCommon('nextMonth')}
                    size={ESize.sm}
                    color="text-gray-600"
                    className="size-9 rtl:-scale-x-100"
                    onClick={() => setViewDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                />
            </div>

            <div className="mb-1 grid grid-cols-7 gap-0.5 sm:gap-1">
                {weekdayLabels(locale).map((weekday, index) => (
                    <Label
                        key={index}
                        variant={EVariantLabel.hint}
                        color="text-gray-500"
                        className="text-center text-[0.65rem] font-medium sm:text-xs"
                    >
                        {weekday}
                    </Label>
                ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5 sm:gap-1" onKeyDown={handleDayKeys}>
                {days.map(({ date, inCurrentMonth }) => {
                    const isSelected = selectedDate ? isSameDay(date, selectedDate) : false;
                    const isToday = isSameDay(date, today);
                    const disabled = isDateDisabled(date, min, max);

                    return (
                        <button
                            key={formatDateValue(date)}
                            type="button"
                            disabled={disabled}
                            data-autofocus={date === focusDay?.date || undefined}
                            aria-label={dayLabel(date)}
                            aria-pressed={isSelected}
                            onClick={() => handleSelect(date)}
                            className={twMerge(
                                'flex aspect-square w-full max-h-9 items-center justify-center rounded-lg text-xs transition-colors sm:text-sm',
                                inCurrentMonth ? 'text-gray-900' : 'text-gray-500',
                                !disabled && !isSelected && 'hover:bg-primary-50',
                                isToday && !isSelected && 'ring-1 ring-primary-300',
                                isSelected && 'bg-primary-500 text-white hover:bg-primary-600',
                                disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
                            )}
                        >
                            {date.getDate()}
                        </button>
                    );
                })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
                <button
                    type="button"
                    onClick={() => handleSelect(today)}
                    className="text-sm font-medium text-primary-600 transition-colors hover:text-primary-700"
                >
                    {tCommon('today')}
                </button>
                {selectedDate && (
                    <button
                        type="button"
                        onClick={() => {
                            onChange('');
                            onClose?.();
                        }}
                        className="text-sm font-medium text-gray-500 transition-colors hover:text-gray-700"
                    >
                        {tCommon('clear')}
                    </button>
                )}
            </div>
        </div>
    );
};

export default DatePickerCalendar;
