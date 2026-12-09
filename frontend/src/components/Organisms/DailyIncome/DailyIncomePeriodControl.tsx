'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { DailyIncomeScope } from '@/lib/daily-income-api';

interface IDailyIncomePeriodControl {
    scope: DailyIncomeScope;
    year: number;
    month: number;
    minYear: number;
    maxYear: number;
    onScopeChange: (scope: DailyIncomeScope) => void;
    onPeriodChange: (year: number, month: number) => void;
    /** Prefix of the button ids, so two pages never share one. */
    idPrefix?: string;
}

const SEGMENT = 'inline-flex h-8 items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors';
const ARROW =
    'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * One compact period control: "all time", or a single month you step through with the arrows
 * (or pick from the grid), in place of a scope switch plus two dropdowns.
 */
export default function DailyIncomePeriodControl({
    scope,
    year,
    month,
    minYear,
    maxYear,
    onScopeChange,
    onPeriodChange,
    idPrefix = 'daily-income',
}: Readonly<IDailyIncomePeriodControl>) {
    const t = useTranslations('admin.dailyIncome');
    const locale = useLocale();
    const intlLocale = locale === 'ar' ? 'ar-TN' : locale === 'en' ? 'en-US' : 'fr-FR';
    const rtl = locale === 'ar';
    const [open, setOpen] = useState(false);
    const [gridYear, setGridYear] = useState(year);
    const rootRef = useRef<HTMLDivElement>(null);
    const isAll = scope === 'all';

    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent | KeyboardEvent) => {
            if (event instanceof KeyboardEvent) {
                if (event.key === 'Escape') setOpen(false);
            } else if (!rootRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', close);
        };
    }, [open]);

    const monthName = (m: number, style: 'long' | 'short' = 'long') => {
        const label = new Date(2000, m - 1, 1).toLocaleDateString(intlLocale, { month: style });
        return label.charAt(0).toUpperCase() + label.slice(1);
    };

    const step = (delta: number) => {
        const index = year * 12 + (month - 1) + delta;
        const nextYear = Math.floor(index / 12);
        if (nextYear < minYear || nextYear > maxYear) return;
        onPeriodChange(nextYear, (index % 12) + 1);
    };
    const atStart = year * 12 + (month - 1) <= minYear * 12;
    const atEnd = year * 12 + (month - 1) >= maxYear * 12 + 11;
    // The arrows point the way time reads: reversed in a right-to-left page.
    const prevGlyph = rtl ? '›' : '‹';
    const nextGlyph = rtl ? '‹' : '›';

    return (
        <div ref={rootRef} className="relative inline-flex h-10 items-center rounded-xl bg-gray-100 p-1">
            <button
                type="button"
                id={`${idPrefix}-scope-global-btn`}
                aria-pressed={isAll}
                onClick={() => onScopeChange('all')}
                className={`${SEGMENT} ${isAll ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
            >
                {t('periodAll')}
            </button>

            {isAll ? (
                <button
                    type="button"
                    id={`${idPrefix}-scope-monthly-btn`}
                    aria-pressed={false}
                    onClick={() => onScopeChange('month')}
                    className={`${SEGMENT} text-gray-600 hover:text-gray-900`}
                >
                    {t('periodMonthly')}
                </button>
            ) : (
                <div className="inline-flex h-8 items-center rounded-lg bg-white shadow-xs">
                    <button type="button" aria-label={t('prevMonth')} className={ARROW} disabled={atStart} onClick={() => step(-1)}>
                        <span aria-hidden>{prevGlyph}</span>
                    </button>
                    <button
                        type="button"
                        id={`${idPrefix}-scope-monthly-btn`}
                        aria-haspopup="dialog"
                        aria-expanded={open}
                        onClick={() => {
                            setGridYear(year);
                            setOpen((value) => !value);
                        }}
                        className="h-8 min-w-32 cursor-pointer px-1 text-sm font-semibold tabular-nums text-gray-900"
                    >
                        {monthName(month)} {year}
                    </button>
                    <button type="button" aria-label={t('nextMonth')} className={ARROW} disabled={atEnd} onClick={() => step(1)}>
                        <span aria-hidden>{nextGlyph}</span>
                    </button>
                </div>
            )}

            {open && !isAll ? (
                <div
                    role="dialog"
                    aria-label={t('pickMonth')}
                    className="absolute end-0 top-full z-30 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-lg"
                >
                    <div className="mb-2 flex items-center justify-between">
                        <button
                            type="button"
                            aria-label={t('prevYear')}
                            className={ARROW}
                            disabled={gridYear <= minYear}
                            onClick={() => setGridYear((value) => value - 1)}
                        >
                            <span aria-hidden>{prevGlyph}</span>
                        </button>
                        <span className="text-sm font-semibold tabular-nums text-gray-900">{gridYear}</span>
                        <button
                            type="button"
                            aria-label={t('nextYear')}
                            className={ARROW}
                            disabled={gridYear >= maxYear}
                            onClick={() => setGridYear((value) => value + 1)}
                        >
                            <span aria-hidden>{nextGlyph}</span>
                        </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                            const selected = m === month && gridYear === year;
                            return (
                                <button
                                    key={m}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => {
                                        onPeriodChange(gridYear, m);
                                        setOpen(false);
                                    }}
                                    className={`h-9 cursor-pointer rounded-lg text-sm font-medium transition-colors ${
                                        selected ? 'bg-primary-500 text-white' : 'text-gray-700 hover:bg-gray-100'
                                    }`}
                                >
                                    {monthName(m, 'short')}
                                </button>
                            );
                        })}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
