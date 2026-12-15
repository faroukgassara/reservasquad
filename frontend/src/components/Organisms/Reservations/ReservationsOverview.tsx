'use client';

import { twMerge } from 'tailwind-merge';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { EInputSize, IconComponentsEnum } from '@/Enum/Enum';

interface ISummarySide {
    label: string;
    amount: string;
    count: string;
}

export interface IReservationsFilter {
    id: string;
    icon: keyof typeof IconComponentsEnum;
    options: { value: string; label: string }[];
    value: string;
    /** The "everything" value: any other value marks the filter as active. */
    allValue: string;
    onChange: (value: string) => void;
    searchable?: boolean;
    isLoading?: boolean;
}

export interface IReservationsOverview {
    unpaid: ISummarySide;
    paid: ISummarySide;
    /** Share of the money already collected, 0..1; null while unknown. */
    paidShare: number | null;
    isLoading: boolean;
    filters: IReservationsFilter[];
    dateFrom: string;
    dateTo: string;
    fromLabel: string;
    toLabel: string;
    onDateFrom: (value: string) => void;
    onDateTo: (value: string) => void;
}

const FILTER = 'rounded-lg border-gray-200 bg-white font-medium text-gray-700 hover:border-gray-300';
const ACTIVE_FILTER = 'rounded-lg border-primary-300 bg-primary-25 font-medium text-primary-700 hover:border-primary-400';

function SummarySide({ side, tone, isLoading }: Readonly<{ side: ISummarySide; tone: 'unpaid' | 'paid'; isLoading: boolean }>) {
    const dot = tone === 'paid' ? 'bg-success-500' : 'bg-warning-500';
    return (
        <div className="flex min-w-0 flex-1 flex-col gap-1 px-4 py-3 sm:px-5">
            <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                <span aria-hidden className={twMerge('size-2 rounded-full', dot)} />
                {side.label}
            </span>
            {isLoading ? (
                <Skeleton className="h-7 w-36" />
            ) : (
                <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xl font-semibold tabular-nums text-gray-900 sm:text-2xl">{side.amount}</span>
                    <span className="text-sm text-gray-500">{side.count}</span>
                </span>
            )}
        </div>
    );
}

/** What is owed and collected, and the filters that narrow the list below. */
export default function ReservationsOverview({
    unpaid,
    paid,
    paidShare,
    isLoading,
    filters,
    dateFrom,
    dateTo,
    fromLabel,
    toLabel,
    onDateFrom,
    onDateTo,
}: Readonly<IReservationsOverview>) {
    const paidPercent = paidShare == null ? null : Math.round(paidShare * 100);
    return (
        <div className="rounded-2xl border border-gray-100 bg-white shadow-xs">
            <div className="flex flex-col divide-y divide-gray-100 sm:flex-row sm:divide-x sm:divide-y-0 rtl:sm:divide-x-reverse">
                <SummarySide side={unpaid} tone="unpaid" isLoading={isLoading} />
                <SummarySide side={paid} tone="paid" isLoading={isLoading} />
            </div>
            {/* Collected vs still owed, by amount. */}
            <div className="px-4 pb-3 sm:px-5">
                <div
                    className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
                    role="img"
                    aria-label={paidPercent == null ? undefined : `${paid.label}: ${paidPercent}%`}
                >
                    <div
                        className="h-full rounded-full bg-warning-400 transition-[width] duration-500"
                        style={{ width: `${paidPercent == null ? 50 : 100 - paidPercent}%` }}
                    />
                    <div className="h-full flex-1 rounded-full bg-success-500" />
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-2.5 sm:px-5">
                {filters.map((filter) => (
                    <Dropdown
                        key={filter.id}
                        id={filter.id}
                        size={EInputSize.small}
                        leftIcon={filter.icon}
                        containerClassName="w-[calc(50%-0.25rem)] sm:w-44"
                        className={filter.value !== filter.allValue ? ACTIVE_FILTER : FILTER}
                        options={filter.options}
                        value={filter.value}
                        searchable={filter.searchable}
                        isLoading={filter.isLoading}
                        onChange={(value) => {
                            if (typeof value === 'string') filter.onChange(value);
                        }}
                    />
                ))}
                <div className="flex w-full items-center gap-1.5 sm:w-auto">
                    <DatePickerField
                        id="reservations-filter-from"
                        size={EInputSize.small}
                        placeholder={fromLabel}
                        containerClassName="flex-1 sm:w-40 sm:flex-none"
                        className={dateFrom ? ACTIVE_FILTER : FILTER}
                        value={dateFrom}
                        max={dateTo || undefined}
                        onChange={onDateFrom}
                    />
                    <span aria-hidden className="text-gray-400">
                        –
                    </span>
                    <DatePickerField
                        id="reservations-filter-to"
                        size={EInputSize.small}
                        placeholder={toLabel}
                        containerClassName="flex-1 sm:w-40 sm:flex-none"
                        className={dateTo ? ACTIVE_FILTER : FILTER}
                        value={dateTo}
                        min={dateFrom || undefined}
                        onChange={onDateTo}
                    />
                </div>
            </div>
        </div>
    );
}
