'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismPosBillingTabs from '@/components/Organisms/Pos/OrganismPosBillingTabs';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import PosFilterBar, { EMPTY_RANGE, dateRangeParams, type PosDateRange } from '@/components/Organisms/Pos/PosFilterBar';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAuthorization } from '@/hooks/useAuthorization';
import { formatMoney } from '@/lib/daily-income-api';
import {
    fetchSaleOrders,
    formatPosDate,
    formatSaleNumber,
    personName,
    toAmount,
    type SaleOrder,
    type SaleOrderStatus,
} from '@/lib/pos-api';
import { SALE_STATUS_BADGE } from '@/lib/pos-documents';
import { Routes } from '@/lib/routes';
import { EBadgeSize, EButtonSize, EButtonType, ESize, IconComponentsEnum } from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

const PER_PAGE = 20;
const SALE_STATUSES: SaleOrderStatus[] = ['DRAFT', 'SENT', 'CONFIRMED', 'CANCELLED'];

type StatusFilter = 'all' | SaleOrderStatus;
type SortValue = 'date-desc' | 'date-asc' | 'total-desc' | 'total-asc';

export default function PosSalesPage() {
    const t = useTranslations('pos.sales');
    const tDocuments = useTranslations('pos.documents');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const { status: authStatus } = useSession();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState<StatusFilter>('all');
    const [range, setRange] = useState<PosDateRange>(EMPTY_RANGE);
    const [sort, setSort] = useState<SortValue>('date-desc');
    const debouncedSearch = useDebouncedValue(search.trim());
    const isFiltered = !!(range.from || range.to) || status !== 'all' || sort !== 'date-desc';

    useEffect(() => {
        if (authStatus !== 'loading' && !isAdmin) {
            router.replace(Routes.Pos.index);
        }
    }, [authStatus, isAdmin, router]);

    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['sale-orders', page, debouncedSearch, status, range, sort],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchSaleOrders({
                page,
                perPage: PER_PAGE,
                search: debouncedSearch || undefined,
                status: status === 'all' ? undefined : status,
                ...dateRangeParams(range),
                sortBy: sort.startsWith('total') ? 'total' : 'date',
                sortOrder: sort.endsWith('asc') ? 'asc' : 'desc',
            }),
        enabled: isAdmin,
    });

    const columns = useMemo(
        (): ITableColumn<SaleOrder>[] => [
            {
                headerElement: {
                    value: 'number',
                    label: t('number'),
                    mobile: 'secondary',
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell mainText={formatSaleNumber(row.number)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'orderDate',
                    label: t('date'),
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell mainText={formatPosDate(row.orderDate)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('client'),
                    mobile: 'title',
                    render: (_: unknown, row: SaleOrder) => <OrganismTable.Cell mainText={personName(row.client)} />,
                },
            },
            {
                headerElement: {
                    value: 'salesperson',
                    label: t('salesperson'),
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell mainText={personName(row.salesperson)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'total',
                    label: t('total'),
                    mobile: 'primary',
                    numeric: true,
                    render: (_: unknown, row: SaleOrder) => {
                        const due = toAmount(row.total) - toAmount(row.amountPaid);
                        return (
                            <OrganismTable.Cell
                                mainText={formatMoney(toAmount(row.total))}
                                supportingText={
                                    row.status === 'CONFIRMED' && toAmount(row.amountPaid) > 0 && due > 0
                                        ? t('remaining', { value: formatMoney(due) })
                                        : undefined
                                }
                            />
                        );
                    },
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('status'),
                    mobile: 'primary',
                    render: (_: unknown, row: SaleOrder) => (
                        <Badge
                            id={`sale-status-${row.id}`}
                            text={t(`status${row.status}`)}
                            type={SALE_STATUS_BADGE[row.status]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t],
    );

    const statusOptions = [
        { value: 'all', label: t('allStatuses') },
        ...SALE_STATUSES.map((value) => ({ value, label: t(`status${value}`) })),
    ];

    if (authStatus === 'loading' || !isAdmin) {
        return null;
    }

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            rightActions={
                <Button
                    id="sale-new"
                    type={EButtonType.primary}
                    size={EButtonSize.medium}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                    text={t('new')}
                    onClick={() => router.push(Routes.Pos.sale('new'))}
                />
            }
            mainSection={
                <Div className="space-y-3">
                    <OrganismPosBillingTabs active="quotations" />
                    <PosFilterBar
                        id="sales-filter"
                        range={range}
                        onRangeChange={(next) => {
                            setRange(next);
                            setPage(1);
                        }}
                        onReset={
                            isFiltered
                                ? () => {
                                      setRange(EMPTY_RANGE);
                                      setStatus('all');
                                      setSort('date-desc');
                                      setPage(1);
                                  }
                                : undefined
                        }
                    >
                        <Dropdown
                            label={t('status')}
                            options={statusOptions}
                            value={status}
                            onChange={(value) => {
                                setStatus(value as StatusFilter);
                                setPage(1);
                            }}
                            containerClassName="w-full sm:w-52"
                        />
                        <Dropdown
                            label={tCommon('sort')}
                            options={[
                                { value: 'date-desc', label: tDocuments('sortNewest') },
                                { value: 'date-asc', label: tDocuments('sortOldest') },
                                { value: 'total-desc', label: tDocuments('sortHighest') },
                                { value: 'total-asc', label: tDocuments('sortLowest') },
                            ]}
                            value={sort}
                            onChange={(value) => {
                                setSort(value as SortValue);
                                setPage(1);
                            }}
                            containerClassName="w-full sm:w-52"
                        />
                    </PosFilterBar>
                    {isError ? (
                        <ErrorState onRetry={() => void refetch()} />
                    ) : (
                        <OrganismTable<SaleOrder>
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
                            onClickRow={(row) => router.push(Routes.Pos.sale(row.id))}
                        />
                    )}
                </Div>
            }
        />
    );
}
