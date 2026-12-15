'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Input from '@/components/Primitives/Input/Input';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { EBadgeSize, EBadgeType, EInputSize, EVariantLabel } from '@/Enum/Enum';
import { formatDateTimeNumeric } from '@/lib/date-utils';
import { fetchWheelHistory, type WheelHistoryFilters, type WheelSpinRecord } from '@/lib/wheel-api';
import type { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

const PER_PAGE = 10;

/** Every spin of the wheel: who spun it, what they won, and whether the prize was collected. */
export default function WheelSpinHistory() {
    const t = useTranslations('settings.wheel.history');
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [result, setResult] = useState('');
    const [spin, setSpin] = useState('');
    const debouncedSearch = useDebouncedValue(search);

    const filters: WheelHistoryFilters = {
        search: debouncedSearch || undefined,
        result: (result || undefined) as WheelHistoryFilters['result'],
        spin: (spin || undefined) as WheelHistoryFilters['spin'],
    };
    const hasFilters = Object.values(filters).some(Boolean) || search !== '';
    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['wheel-history', page, filters],
        placeholderData: keepPreviousData,
        queryFn: () => fetchWheelHistory({ page, perPage: PER_PAGE, ...filters }),
    });
    // Any filter change starts again from the first page.
    const change = (setter: (value: string) => void) => (value: string) => {
        setter(value);
        setPage(1);
    };
    const reset = () => {
        setSearch('');
        setResult('');
        setSpin('');
        setPage(1);
    };
    const resultOptions = [
        { value: '', label: t('filters.allResults') },
        { value: 'won', label: t('filters.won') },
        { value: 'lost', label: t('filters.lost') },
    ];
    const spinOptions = [
        { value: '', label: t('filters.allSpins') },
        { value: 'free', label: t('freeSpin') },
        { value: 'paid', label: t('filters.paid') },
    ];

    const columns = useMemo(
        (): ITableColumn<WheelSpinRecord>[] => [
            {
                headerElement: {
                    value: 'createdAt',
                    label: t('date'),
                    mobile: 'secondary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell mainText={formatDateTimeNumeric(row.createdAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('student'),
                    mobile: 'primary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell mainText={`${row.client.firstName} ${row.client.lastName}`} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'label',
                    label: t('result'),
                    mobile: 'primary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell
                            mainText={row.label}
                            supportingText={
                                row.prizeKind === 'points' && row.points != null
                                    ? t('pointsWon', { count: row.points })
                                    : (row.productName ?? undefined)
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'cost',
                    label: t('spin'),
                    mobile: 'secondary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell
                            mainText={row.cost > 0 ? t('paidSpin', { count: row.cost }) : t('freeSpin')}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('status'),
                    mobile: 'primary',
                    render: (_: unknown, row: WheelSpinRecord) => {
                        let text: string;
                        let type = EBadgeType.success;
                        if (row.prizeKind === 'nothing') {
                            text = t('statusNothing');
                            type = EBadgeType.primary;
                        } else if (row.prizeKind === 'points') {
                            text = t('statusCredited');
                        } else if (row.prizeKind === 'pass') {
                            text = t('statusApplied');
                        } else if (row.handedOver) {
                            text = t('statusHandedOver');
                        } else {
                            text = t('statusToHandOver');
                            type = EBadgeType.warning;
                        }
                        return (
                            <Div className="flex whitespace-nowrap py-1 laptop:px-4 laptop:py-3">
                                <Badge id={`wheel-spin-${row.id}`} text={text} type={type} size={EBadgeSize.small} />
                            </Div>
                        );
                    },
                },
            },
        ],
        [t],
    );

    return (
        <section className="flex flex-col gap-3">
            <Div className="flex flex-col gap-0.5">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold!">
                    {t('title')}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {t('subtitle')}
                </Label>
            </Div>

            <Div className="flex flex-wrap items-center gap-2">
                <Div className="min-w-48 flex-1">
                    <Input
                        id="wheel-history-search"
                        size={EInputSize.small}
                        leftIcon="search"
                        placeholder={t('filters.searchPlaceholder')}
                        value={search}
                        onChange={(e) => change(setSearch)(e.target.value)}
                    />
                </Div>
                <Div className="w-[calc(50%-0.25rem)] sm:w-44">
                    <Dropdown
                        id="wheel-history-result"
                        size={EInputSize.small}
                        options={resultOptions}
                        value={result}
                        onChange={(value) => change(setResult)(String(value ?? ''))}
                    />
                </Div>
                <Div className="w-[calc(50%-0.25rem)] sm:w-44">
                    <Dropdown
                        id="wheel-history-spin"
                        size={EInputSize.small}
                        options={spinOptions}
                        value={spin}
                        onChange={(value) => change(setSpin)(String(value ?? ''))}
                    />
                </Div>
                {data ? (
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="tabular-nums">
                        {t('count', { count: data.meta.total })}
                    </Label>
                ) : null}
                {hasFilters ? (
                    <button
                        type="button"
                        onClick={reset}
                        className="min-h-9 cursor-pointer rounded-lg px-2 text-sm font-semibold text-primary-600 hover:bg-gray-100 sm:min-h-8"
                    >
                        {t('filters.reset')}
                    </button>
                ) : null}
            </Div>
            {isError ? <ErrorState onRetry={() => void refetch()} /> : null}
            <OrganismTable<WheelSpinRecord>
                columns={columns}
                rows={data?.data ?? []}
                pageSize={PER_PAGE}
                searchable={false}
                isLoading={isLoading}
                isRefreshing={isPlaceholderData}
                emptyMessage={t('empty')}
                page={page}
                totalRows={data?.meta?.total ?? 0}
                onPageChange={setPage}
            />
        </section>
    );
}
