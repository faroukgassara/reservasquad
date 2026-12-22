'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Div from '@/components/Primitives/Div/Div';
import { EButtonSize, EButtonType } from '@/Enum/Enum';
import { tunisDayStart } from '@/lib/format';

export interface PosDateRange {
    /** "YYYY-MM-DD", empty when open on that side. Both ends are included. */
    from: string;
    to: string;
}

export const EMPTY_RANGE: PosDateRange = { from: '', to: '' };

/** The day after a "YYYY-MM-DD", for the API's exclusive upper bound. */
function nextDay(day: string): string {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
}

/** For columns holding a date without a time. */
export function dateRangeParams({ from, to }: PosDateRange) {
    return { from: from || undefined, to: to ? nextDay(to) : undefined };
}

/** For timestamps: whole days in Tunis. */
export function timeRangeParams({ from, to }: PosDateRange) {
    return {
        from: from ? tunisDayStart(from).toISOString() : undefined,
        to: to ? tunisDayStart(nextDay(to)).toISOString() : undefined,
    };
}

/** The filters of a POS list: date range, then whatever dropdowns the list adds, then reset. */
export default function PosFilterBar({
    id,
    range,
    onRangeChange,
    onReset,
    children,
}: Readonly<{
    id: string;
    range: PosDateRange;
    onRangeChange: (range: PosDateRange) => void;
    /** Pass only when something is filtered: shows the reset button. */
    onReset?: () => void;
    children?: ReactNode;
}>) {
    const t = useTranslations('pos.documents');
    const tCommon = useTranslations('common');

    return (
        <Div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
            <DatePickerField
                id={`${id}-from`}
                label={t('dateFrom')}
                value={range.from}
                max={range.to || undefined}
                onChange={(from) => onRangeChange({ ...range, from })}
                containerClassName="w-full sm:w-44"
            />
            <DatePickerField
                id={`${id}-to`}
                label={t('dateTo')}
                value={range.to}
                min={range.from || undefined}
                onChange={(to) => onRangeChange({ ...range, to })}
                containerClassName="w-full sm:w-44"
            />
            {children}
            {onReset ? (
                <Button
                    id={`${id}-reset`}
                    type={EButtonType.tertiary}
                    size={EButtonSize.medium}
                    text={tCommon('reset')}
                    onClick={onReset}
                />
            ) : null}
        </Div>
    );
}
