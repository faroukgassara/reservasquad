'use client';

import type { ReactNode } from 'react';
import DailyIncomePeriodControl from '@/components/Organisms/DailyIncome/DailyIncomePeriodControl';

export interface ReportPeriodToolbarProps {
    scope: 'month' | 'all';
    year: number;
    month: number;
    yearOptions: { value: string; label: string }[];
    monthOptions: { value: string; label: string }[];
    onScopeChange: (scope: 'month' | 'all') => void;
    onYearChange: (year: number) => void;
    onMonthChange: (month: number) => void;
    rightActions?: ReactNode;
    scopeIdPrefix?: string;
}

/** The same period control as the daily income page: all time, or one month stepped with arrows. */
export default function ReportPeriodToolbar({
    scope,
    year,
    month,
    yearOptions,
    onScopeChange,
    onYearChange,
    onMonthChange,
    rightActions,
    scopeIdPrefix = 'report',
}: Readonly<ReportPeriodToolbarProps>) {
    const years = yearOptions.map((option) => Number(option.value)).filter(Number.isFinite);
    const minYear = years.length ? Math.min(...years) : year;
    const maxYear = years.length ? Math.max(...years) : year;

    return (
        <div className="flex flex-wrap items-center justify-end gap-2">
            <DailyIncomePeriodControl
                idPrefix={scopeIdPrefix}
                scope={scope}
                year={year}
                month={month}
                minYear={minYear}
                maxYear={maxYear}
                onScopeChange={onScopeChange}
                onPeriodChange={(nextYear, nextMonth) => {
                    if (nextYear !== year) onYearChange(nextYear);
                    if (nextMonth !== month) onMonthChange(nextMonth);
                }}
            />
            {rightActions}
        </div>
    );
}
