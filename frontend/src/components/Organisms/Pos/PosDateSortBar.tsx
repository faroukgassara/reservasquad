'use client';

import { useTranslations } from 'next-intl';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';

export type ListSort = 'newest' | 'oldest' | 'amountDesc' | 'amountAsc';

interface IPosDateSortBar {
    /** Prefix of the field ids, so two lists never share one. */
    id: string;
    dateFrom: string;
    dateTo: string;
    sort: ListSort;
    onDateFrom: (value: string) => void;
    onDateTo: (value: string) => void;
    onSort: (value: ListSort) => void;
}

/** A date range and a sort order for a till list. */
export default function PosDateSortBar({ id, dateFrom, dateTo, sort, onDateFrom, onDateTo, onSort }: Readonly<IPosDateSortBar>) {
    const t = useTranslations('common');
    return (
        <>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:items-end">
            <DatePickerField id={`${id}-from`} label={t('dateFrom')} value={dateFrom} max={dateTo || undefined} onChange={onDateFrom} />
            <DatePickerField id={`${id}-to`} label={t('dateTo')} value={dateTo} min={dateFrom || undefined} onChange={onDateTo} />
            <Dropdown
                id={`${id}-sort`}
                label={t('sort')}
                options={[
                    { value: 'newest', label: t('sortNewest') },
                    { value: 'oldest', label: t('sortOldest') },
                    { value: 'amountDesc', label: t('sortAmountDesc') },
                    { value: 'amountAsc', label: t('sortAmountAsc') },
                ]}
                value={sort}
                onChange={(value) => onSort(value as ListSort)}
            />
        </div>
        {dateFrom || dateTo ? (
            <button
                type="button"
                onClick={() => {
                    onDateFrom('');
                    onDateTo('');
                }}
                className="min-h-11 cursor-pointer self-start rounded-lg px-2 text-sm font-semibold text-primary-600 hover:bg-gray-100 sm:min-h-8"
            >
                {t('clearDates')}
            </button>
        ) : null}
        </>
    );
}
