'use client';

import PosDateSortBar, { type ListSort } from '@/components/Organisms/Pos/PosDateSortBar';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismPosBillingTabs from '@/components/Organisms/Pos/OrganismPosBillingTabs';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Label from '@/components/Primitives/Label/Label';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAuthorization } from '@/hooks/useAuthorization';
import { formatMoney } from '@/lib/daily-income-api';
import {
    fetchInvoices,
    formatPosDate,
    personName,
    toAmount,
    todayInput,
    type Invoice,
    type InvoicePaymentState,
    type InvoiceStatus,
    type InvoiceType,
} from '@/lib/pos-api';
import { INVOICE_STATUS_BADGE, PAYMENT_STATE_BADGE } from '@/lib/pos-documents';
import { Routes } from '@/lib/routes';
import { EBadgeSize, EButtonSize, EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

const PER_PAGE = 20;
const INVOICE_STATUSES: InvoiceStatus[] = ['DRAFT', 'POSTED', 'CANCELLED'];
const PAYMENT_STATES: InvoicePaymentState[] = ['NOT_PAID', 'PARTIAL', 'PAID'];

export default function PosInvoicesPage() {
    const t = useTranslations('pos.invoices');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const { status: authStatus } = useSession();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [type, setType] = useState<'all' | InvoiceType>('all');
    const [status, setStatus] = useState<'all' | InvoiceStatus>('all');
    const [paymentState, setPaymentState] = useState<'all' | InvoicePaymentState>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sort, setSort] = useState<ListSort>('newest');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const hasActiveFilters = type !== 'all' || status !== 'all' || paymentState !== 'all';
    const debouncedSearch = useDebouncedValue(search.trim());

    useEffect(() => {
        if (authStatus !== 'loading' && !isAdmin) {
            router.replace(Routes.Pos.index);
        }
    }, [authStatus, isAdmin, router]);

    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['invoices', page, debouncedSearch, type, status, paymentState, dateFrom, dateTo, sort],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchInvoices({
                page,
                perPage: PER_PAGE,
                search: debouncedSearch || undefined,
                type: type === 'all' ? undefined : type,
                status: status === 'all' ? undefined : status,
                paymentState: paymentState === 'all' ? undefined : paymentState,
                dateFrom: dateFrom || undefined,
                dateTo: dateTo || undefined,
                sort: sort === 'newest' ? undefined : sort,
            }),
        enabled: isAdmin,
    });

    const columns = useMemo((): ITableColumn<Invoice>[] => {
        const today = todayInput();
        return [
            {
                headerElement: {
                    value: 'number',
                    label: t('number'),
                    mobile: 'primary',
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell
                            mainText={row.displayNumber}
                            supportingText={row.type === 'CREDIT_NOTE' ? t('typeCREDIT_NOTE') : undefined}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('client'),
                    mobile: 'title',
                    render: (_: unknown, row: Invoice) => <OrganismTable.Cell mainText={personName(row.client)} />,
                },
            },
            {
                headerElement: {
                    value: 'invoiceDate',
                    label: t('date'),
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell
                            mainText={row.status === 'DRAFT' || !row.invoiceDate ? '' : formatPosDate(row.invoiceDate)}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'dueDate',
                    label: t('dueDate'),
                    render: (_: unknown, row: Invoice) => {
                        if (row.paymentState === 'PAID' || !row.dueDate) {
                            return <OrganismTable.Cell mainText="" />;
                        }
                        const overdue = row.dueDate.slice(0, 10) < today;
                        const due = new Date(row.dueDate.slice(0, 10));
                        const now = new Date(today.slice(0, 10));
                        const diffDays = Math.round((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
                        const dueText =
                            diffDays > 0 && diffDays <= 60
                                ? t('daysAgo', { count: diffDays })
                                : formatPosDate(row.dueDate);
                        return (
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color={overdue ? 'text-danger-600' : 'text-gray-900'}
                                className={overdue ? 'font-semibold' : ''}
                            >
                                {dueText}
                            </Label>
                        );
                    },
                },
            },
            {
                headerElement: {
                    value: 'untaxed',
                    label: t('untaxed'),
                    numeric: true,
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell mainText={formatMoney(toAmount(row.untaxed))} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'total',
                    label: t('total'),
                    mobile: 'primary',
                    numeric: true,
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell mainText={formatMoney(toAmount(row.total))} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'paymentState',
                    label: t('paymentState'),
                    mobile: 'primary',
                    render: (_: unknown, row: Invoice) => (
                        <Badge
                            id={`invoice-payment-${row.id}`}
                            text={t(`payment${row.paymentState}`)}
                            type={PAYMENT_STATE_BADGE[row.paymentState]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('status'),
                    render: (_: unknown, row: Invoice) => (
                        <Badge
                            id={`invoice-status-${row.id}`}
                            text={t(`status${row.status}`)}
                            type={INVOICE_STATUS_BADGE[row.status]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ];
    }, [t]);

    const rows = useMemo(() => data?.data ?? [], [data?.data]);
    const summary = data?.summary;
    const resetPage = () => setPage(1);

    if (authStatus === 'loading' || !isAdmin) {
        return null;
    }

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            rightActions={
                <Button
                    id="invoice-new"
                    type={EButtonType.primary}
                    size={EButtonSize.medium}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                    text={t('new')}
                    onClick={() => router.push(Routes.Pos.invoice('new'))}
                />
            }
            mainSection={
                <Div className="space-y-3">
                    <Div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                        <Div className="flex items-center gap-2">
                            <OrganismPosBillingTabs active="invoices" />
                            <Button
                                id="invoice-filters-toggle"
                                type={hasActiveFilters ? EButtonType.primary : EButtonType.secondary}
                                size={EButtonSize.medium}
                                iconPosition="only"
                                icon={{
                                    name: IconComponentsEnum.filter,
                                    size: ESize.sm,
                                    color: hasActiveFilters ? 'text-white' : 'text-primary-500',
                                }}
                                onClick={() => setFiltersOpen((open) => !open)}
                                aria-label={tCommon('filter')}
                                aria-expanded={filtersOpen}
                                aria-controls="invoice-filters"
                                className="shrink-0 sm:hidden"
                            />
                        </Div>
                        <Div
                            id="invoice-filters"
                            className={twMerge(
                                'flex-1 flex-col gap-2 sm:flex sm:flex-row sm:justify-end',
                                filtersOpen ? 'flex' : 'hidden',
                            )}
                        >
                        <Dropdown
                            options={[
                                { value: 'all', label: t('allTypes') },
                                { value: 'INVOICE', label: t('typeINVOICE') },
                                { value: 'CREDIT_NOTE', label: t('typeCREDIT_NOTE') },
                            ]}
                            value={type}
                            onChange={(value) => {
                                setType(value as 'all' | InvoiceType);
                                resetPage();
                            }}
                            containerClassName="w-full sm:w-44"
                        />
                        <Dropdown
                            options={[
                                { value: 'all', label: t('allStatuses') },
                                ...INVOICE_STATUSES.map((value) => ({ value, label: t(`status${value}`) })),
                            ]}
                            value={status}
                            onChange={(value) => {
                                setStatus(value as 'all' | InvoiceStatus);
                                resetPage();
                            }}
                            containerClassName="w-full sm:w-44"
                        />
                        <Dropdown
                            leftIcon="filter"
                            options={[
                                { value: 'all', label: t('allPaymentStates') },
                                ...PAYMENT_STATES.map((value) => ({ value, label: t(`payment${value}`) })),
                            ]}
                            value={paymentState}
                            onChange={(value) => {
                                setPaymentState(value as 'all' | InvoicePaymentState);
                                resetPage();
                            }}
                            containerClassName="w-full sm:w-52"
                        />
                        </Div>
                    </Div>
                    <PosDateSortBar
                        id="invoice"
                        dateFrom={dateFrom}
                        dateTo={dateTo}
                        sort={sort}
                        onDateFrom={(value) => {
                            setDateFrom(value);
                            resetPage();
                        }}
                        onDateTo={(value) => {
                            setDateTo(value);
                            resetPage();
                        }}
                        onSort={(value) => {
                            setSort(value);
                            resetPage();
                        }}
                    />
                    {summary ? (
                        <section
                            aria-label={t('summaryTitle', { count: summary.count })}
                            className="rounded-2xl border border-gray-200 bg-white px-4 py-3"
                        >
                            <Label as="h2" variant={EVariantLabel.caption} color="text-gray-600" className="block">
                                {t('summaryTitle', { count: summary.count })}
                            </Label>
                            <dl className="mt-1 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                {[
                                    [t('untaxed'), summary.untaxed],
                                    [t('total'), summary.total],
                                    [t('summaryPaid'), summary.amountPaid],
                                    [t('amountDue'), summary.total - summary.amountPaid],
                                ].map(([label, value]) => (
                                    <div key={label} className="min-w-0">
                                        <dt className="text-xs text-gray-600">{label}</dt>
                                        <dd className="text-base font-semibold text-gray-900 tabular-nums">
                                            {formatMoney(Number(value))}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    ) : null}
                    {isError ? (
                        <ErrorState onRetry={() => void refetch()} />
                    ) : (
                        <OrganismTable<Invoice>
                            columns={columns}
                            rows={rows}
                            pageSize={PER_PAGE}
                            searchable
                            searchValue={search}
                            onSearchChange={(value) => {
                                setSearch(value);
                                resetPage();
                            }}
                            placeholder={t('searchPlaceholder')}
                            isLoading={isLoading}
                            isRefreshing={isPlaceholderData}
                            emptyMessage={t('empty')}
                            page={page}
                            totalRows={data?.meta?.total ?? 0}
                            onPageChange={setPage}
                            onClickRow={(row) => router.push(Routes.Pos.invoice(row.id))}
                        />
                    )}
                </Div>
            }
        />
    );
}
