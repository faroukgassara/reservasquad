'use client';

import { type ListSort } from '@/components/Organisms/Pos/PosDateSortBar';
import { FilterBar, FilterSelect, filterFieldClass } from '@/components/Organisms/Pos/PosFilterControls';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import OrganismSubscriptionAnalytics from '@/components/Organisms/Pos/OrganismSubscriptionAnalytics';
import { twMerge } from 'tailwind-merge';
import { useAuthorization } from '@/hooks/useAuthorization';
import { usePosSubscriptionColumns } from '@/hooks/usePosSubscriptionColumns';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
    fetchSubscriptions,
    fetchSubscriptionSummary,
    type Subscription,
    type SubscriptionState,
    type SubscriptionStatus,
} from '@/lib/pos-api';
import { Routes } from '@/lib/routes';
import { EButtonSize, EButtonType, EInputSize, ESize, IconComponentsEnum } from '@/Enum/Enum';

const PER_PAGE = 20;

type Filter = 'all' | SubscriptionState | 'DRAFT' | 'CANCELLED';
type SubscriptionsTab = 'list' | 'analytics';

const FILTERS: { value: Filter; status?: SubscriptionStatus; state?: SubscriptionState }[] = [
    { value: 'all' },
    { value: 'running', state: 'running' },
    { value: 'expiring', state: 'expiring' },
    { value: 'expired', state: 'expired' },
    { value: 'DRAFT', status: 'DRAFT' },
    { value: 'CANCELLED', status: 'CANCELLED' },
];

export default function PosSubscriptionsPage() {
    const t = useTranslations('pos.subscriptions');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    const searchParams = useSearchParams();
    const requestedTab = (searchParams.get('tab') as SubscriptionsTab) || 'list';
    const [activeTab, setActiveTab] = useState<SubscriptionsTab>(
        isAdmin && requestedTab === 'analytics' ? 'analytics' : 'list',
    );

    const [clearTabParam, setClearTabParam] = useState(false);
    if (!isAdmin && activeTab === 'analytics') {
        setActiveTab('list');
        setClearTabParam(true);
    }

    useEffect(() => {
        if (!clearTabParam || !searchParams.has('tab')) return;
        const params = new URLSearchParams(searchParams.toString());
        params.delete('tab');
        const qs = params.toString();
        router.replace(qs ? `?${qs}` : window.location.pathname, { scroll: false });
    }, [clearTabParam, router, searchParams]);

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sort, setSort] = useState<ListSort>('newest');
    const debouncedSearch = useDebouncedValue(search);
    const columns = usePosSubscriptionColumns({ withClient: true });

    const handleTabChange = (val: string) => {
        const nextTab = val as SubscriptionsTab;
        setActiveTab(nextTab);
        setClearTabParam(false);
        const params = new URLSearchParams(searchParams.toString());
        if (nextTab === 'list') {
            params.delete('tab');
        } else {
            params.set('tab', nextTab);
        }
        const qs = params.toString();
        router.replace(qs ? `?${qs}` : window.location.pathname, { scroll: false });
    };

    const tabOptions = [
        { value: 'list', label: t('tabList') },
        { value: 'analytics', label: t('tabAnalytics') },
    ];

    const { status, state } = FILTERS.find((item) => item.value === filter) ?? FILTERS[0];

    const { data: summary, isLoading: isSummaryLoading } = useQuery({
        queryKey: ['subscriptions-summary'],
        queryFn: fetchSubscriptionSummary,
    });

    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['subscriptions', page, debouncedSearch, filter, dateFrom, dateTo, sort],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchSubscriptions({
                page,
                perPage: PER_PAGE,
                search: debouncedSearch || undefined,
                status,
                state,
                dateFrom: dateFrom || undefined,
                dateTo: dateTo || undefined,
                sort: sort === 'newest' ? undefined : sort,
            }),
    });

    return (
        <LayoutWrapper
            title={isAdmin && activeTab === 'analytics' ? t('analyticsTitle') : t('title')}
            subTitle={isAdmin && activeTab === 'analytics' ? t('analyticsSubtitle') : t('subtitle')}
            rightActions={
                <Button
                    id="subscription-new"
                    type={EButtonType.primary}
                    size={EButtonSize.medium}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                    text={t('new')}
                    onClick={() => router.push(Routes.Pos.subscription('new'))}
                />
            }
            mainSection={
                <Div className="space-y-4">
                    {isAdmin && (
                        <Tabs variant="underline" options={tabOptions} value={activeTab} onChange={handleTabChange} />
                    )}

                    {isAdmin && activeTab === 'analytics' ? (
                        <OrganismSubscriptionAnalytics />
                    ) : (
                        <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                        <button
                            type="button"
                            aria-pressed={filter === 'all'}
                            onClick={() => {
                                setFilter('all');
                                setPage(1);
                            }}
                            className={twMerge(
                                'text-start rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 cursor-pointer',
                                filter === 'all'
                                    ? 'ring-2 ring-primary-500 shadow-md'
                                    : 'hover:border-gray-300 hover:shadow-xs',
                            )}
                        >
                            <StatCard
                                icon={IconComponentsEnum.layers}
                                iconBg="bg-primary-50"
                                iconColor="text-primary-600"
                                label={t('filter_all')}
                                value={summary?.all != null ? String(summary.all) : data?.meta?.total != null && filter === 'all' ? String(data.meta.total) : '—'}
                                isLoading={isSummaryLoading && !summary}
                                compact
                            />
                        </button>
                        <button
                            type="button"
                            aria-pressed={filter === 'running'}
                            onClick={() => {
                                setFilter('running');
                                setPage(1);
                            }}
                            className={twMerge(
                                'text-start rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 cursor-pointer',
                                filter === 'running'
                                    ? 'ring-2 ring-success-500 shadow-md'
                                    : 'hover:border-gray-300 hover:shadow-xs',
                            )}
                        >
                            <StatCard
                                icon={IconComponentsEnum.checkCircle}
                                iconBg="bg-success-50"
                                iconColor="text-success-600"
                                label={t('filter_running')}
                                value={summary?.running != null ? String(summary.running) : data?.meta?.total != null && filter === 'running' ? String(data.meta.total) : '—'}
                                isLoading={isSummaryLoading && !summary}
                                compact
                            />
                        </button>
                        <button
                            type="button"
                            aria-pressed={filter === 'expiring'}
                            onClick={() => {
                                setFilter('expiring');
                                setPage(1);
                            }}
                            className={twMerge(
                                'text-start rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 cursor-pointer',
                                filter === 'expiring'
                                    ? 'ring-2 ring-warning-500 shadow-md'
                                    : 'hover:border-gray-300 hover:shadow-xs',
                            )}
                        >
                            <StatCard
                                icon={IconComponentsEnum.alert}
                                iconBg="bg-warning-50"
                                iconColor="text-warning-600"
                                label={t('filter_expiring')}
                                value={summary?.expiring != null ? String(summary.expiring) : data?.meta?.total != null && filter === 'expiring' ? String(data.meta.total) : '—'}
                                isLoading={isSummaryLoading && !summary}
                                compact
                            />
                        </button>
                        <button
                            type="button"
                            aria-pressed={filter === 'expired'}
                            onClick={() => {
                                setFilter('expired');
                                setPage(1);
                            }}
                            className={twMerge(
                                'text-start rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 cursor-pointer',
                                filter === 'expired'
                                    ? 'ring-2 ring-danger-500 shadow-md'
                                    : 'hover:border-gray-300 hover:shadow-xs',
                            )}
                        >
                            <StatCard
                                icon={IconComponentsEnum.clock}
                                iconBg="bg-danger-50"
                                iconColor="text-danger-600"
                                label={t('filter_expired')}
                                value={summary?.expired != null ? String(summary.expired) : data?.meta?.total != null && filter === 'expired' ? String(data.meta.total) : '—'}
                                isLoading={isSummaryLoading && !summary}
                                compact
                            />
                        </button>
                    </div>
                    <FilterBar>
                        <FilterSelect
                            id="subscription-filter"
                            icon="filter"
                            ariaLabel={t('status')}
                            options={FILTERS.map(({ value }) => ({ value, label: t(`filter_${value}`) }))}
                            value={filter}
                            allValue="all"
                            className="sm:w-52"
                            onChange={(value) => {
                                setFilter(value as Filter);
                                setPage(1);
                            }}
                        />
                        <div className="flex w-full items-center gap-1.5 sm:w-auto">
                            <DatePickerField
                                id="subscription-from"
                                size={EInputSize.small}
                                placeholder={tCommon('dateFrom')}
                                containerClassName="flex-1 sm:w-40 sm:flex-none"
                                className={filterFieldClass(dateFrom !== '')}
                                value={dateFrom}
                                max={dateTo || undefined}
                                onChange={(value) => {
                                    setDateFrom(value);
                                    setPage(1);
                                }}
                            />
                            <span aria-hidden className="text-gray-400">
                                –
                            </span>
                            <DatePickerField
                                id="subscription-to"
                                size={EInputSize.small}
                                placeholder={tCommon('dateTo')}
                                containerClassName="flex-1 sm:w-40 sm:flex-none"
                                className={filterFieldClass(dateTo !== '')}
                                value={dateTo}
                                min={dateFrom || undefined}
                                onChange={(value) => {
                                    setDateTo(value);
                                    setPage(1);
                                }}
                            />
                        </div>
                        <FilterSelect
                            id="subscription-sort"
                            icon="arrowDown"
                            options={[
                                { value: 'newest', label: tCommon('sortNewest') },
                                { value: 'oldest', label: tCommon('sortOldest') },
                                { value: 'amountDesc', label: tCommon('sortAmountDesc') },
                                { value: 'amountAsc', label: tCommon('sortAmountAsc') },
                            ]}
                            value={sort}
                            allValue="newest"
                            className="sm:ms-auto sm:w-52"
                            onChange={(value) => {
                                setSort(value as ListSort);
                                setPage(1);
                            }}
                        />
                    </FilterBar>
                    {isError ? <ErrorState onRetry={() => void refetch()} /> : null}
                    <OrganismTable<Subscription>
                        columns={columns}
                        rows={data?.data ?? []}
                        pageSize={PER_PAGE}
                        searchable
                        searchValue={search}
                        onSearchChange={(value) => {
                            setSearch(value);
                            setPage(1);
                        }}
                        placeholder={t('searchPlaceholder')}
                        isLoading={isLoading}
                        isRefreshing={isPlaceholderData}
                        emptyMessage={t('empty')}
                        page={page}
                        totalRows={data?.meta?.total ?? 0}
                        onPageChange={setPage}
                        onClickRow={(row) => router.push(Routes.Pos.subscription(row.id))}
                    />
                        </>
                    )}
                </Div>
            }
        />
    );
}
