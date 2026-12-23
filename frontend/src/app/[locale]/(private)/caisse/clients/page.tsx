'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import CreditClientFormModal from '@/components/Modals/CreditClientFormModal/CreditClientFormModal';
import ExportClientPhonesModal from '@/components/Modals/ExportClientPhonesModal/ExportClientPhonesModal';
import {
    toClientInput,
    type CreditClientFormValues,
} from '@/components/Organisms/OrganismClientFormFields/OrganismClientFormFields';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import PosPhotoCell from '@/components/Organisms/Pos/PosPhotoCell';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { createCreditClient, fetchCreditClients, fetchCreditSummary, type CreditClientListItem } from '@/lib/credit-api';
import { formatMoney } from '@/lib/daily-income-api';
import { downloadEntranceQr } from '@/lib/entrance-qr';
import { Routes } from '@/lib/routes';
import {
    EBadgeSize,
    EBadgeType,
    EButtonSize,
    EButtonType,
    EInputSize,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { IDropdownOption } from '@/interfaces/IPrimitives/IDropdown/IDropdown';

const PER_PAGE = 10;
type ClientFilter = 'all' | 'with_balance' | 'settled';
type ClientSort = 'alpha_asc' | 'alpha_desc' | 'created_desc' | 'created_asc' | 'debt_desc' | 'debt_asc';

const SORTS: Record<ClientSort, { by: string; order: 'asc' | 'desc'; label: string; icon: IconComponentsEnum }> = {
    alpha_asc: { by: 'firstName', order: 'asc', label: 'sortAlphaAsc', icon: IconComponentsEnum.arrowUp },
    alpha_desc: { by: 'firstName', order: 'desc', label: 'sortAlphaDesc', icon: IconComponentsEnum.arrowDown },
    debt_desc: { by: 'remaining', order: 'desc', label: 'sortDebtDesc', icon: IconComponentsEnum.arrowDown },
    debt_asc: { by: 'remaining', order: 'asc', label: 'sortDebtAsc', icon: IconComponentsEnum.arrowUp },
    created_desc: { by: 'createdAt', order: 'desc', label: 'sortDateDesc', icon: IconComponentsEnum.clock },
    created_asc: { by: 'createdAt', order: 'asc', label: 'sortDateAsc', icon: IconComponentsEnum.clock },
};

export default function PosClientsPage() {
    const t = useTranslations('pos.clients');
    const tCredits = useTranslations('admin.credits');
    const tCommon = useTranslations('common');
    const tPhoneExport = useTranslations('phoneExport');
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal, closeModal, modalPortal } = useModal();
    const { openModal: openExportPhonesModal, modalPortal: exportPhonesModalPortal } = useModal();
    const [generatingQr, setGeneratingQr] = useState(false);
    const handleEntranceQr = async () => {
        setGeneratingQr(true);
        try {
            await downloadEntranceQr();
        } catch (error) {
            openToast(tCommon('error'), error instanceof Error ? error.message : t('entranceQrFailed'), {
                type: EToastType.ERROR,
            });
        } finally {
            setGeneratingQr(false);
        }
    };
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [filter, setFilter] = useState<ClientFilter>('all');
    const [sortSelection, setSortSelection] = useState<ClientSort>('alpha_asc');
    const { by: sortBy, order: sortOrder } = SORTS[sortSelection];
    const [page, setPage] = useState(1);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['credit-clients', page, debouncedSearch, filter, sortBy, sortOrder],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchCreditClients({
                page,
                perPage: PER_PAGE,
                search: debouncedSearch || undefined,
                filter,
                sortBy,
                sortOrder,
            }),
    });

    const { data: summary, isLoading: summaryLoading } = useQuery({
        queryKey: ['credit-summary'],
        queryFn: fetchCreditSummary,
    });

    const createMutation = useMutation({
        mutationFn: createCreditClient,
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['credit-clients'] });
            void queryClient.invalidateQueries({ queryKey: ['credit-summary'] });
            openToast(tCommon('success'), tCredits('createClient'), { type: EToastType.SUCCESS });
            closeModal();
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const handleCreate = async (values: CreditClientFormValues) => {
        await createMutation.mutateAsync(toClientInput(values));
    };

    const sortOptions: IDropdownOption[] = (Object.keys(SORTS) as ClientSort[]).map((value) => ({
        value,
        label: t(SORTS[value].label as 'sortAlphaAsc'),
        icon: <Icon name={SORTS[value].icon} size={ESize.sm} color="text-gray-500" />,
    }));

    const handleSortChange = (val: string | number | (string | number)[]) => {
        if (typeof val !== 'string') return;
        setSortSelection(val as ClientSort);
        setPage(1);
    };

    const columns = useMemo(
        (): ITableColumn<CreditClientListItem>[] => [
            {
                headerElement: {
                    value: 'imageUrl',
                    label: tCommon('photo'),
                    mobile: 'secondary',
                    render: (_: unknown, row: CreditClientListItem) => (
                        <PosPhotoCell firstName={row.firstName} lastName={row.lastName} imageUrl={row.imageUrl} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'name',
                    label: t('client'),
                    sortable: true,
                    mobile: 'primary',
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell
                            mainText={`${row.firstName} ${row.lastName}`}
                            supportingText={row.email || undefined}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'phone',
                    label: t('phone'),
                    mobile: 'primary',
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell
                            mainText={row.phone || tCredits('noPhone')}
                            supportingText={
                                row.cin
                                    ? t('cinValue', { value: row.cin })
                                    : row.taxId
                                      ? t('taxIdValue', { value: row.taxId })
                                      : undefined
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'totalCredit',
                    label: t('totalCredit'),
                    numeric: true,
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell
                            mainText={formatMoney(row.totalCredit)}
                            supportingText={
                                row.creditCount > 0
                                    ? tCredits('creditCount', { count: row.creditCount })
                                    : undefined
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'totalPaid',
                    label: t('totalPaid'),
                    numeric: true,
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell mainText={formatMoney(row.totalPaid)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'remaining',
                    label: t('balance'),
                    sortable: true,
                    mobile: 'primary',
                    numeric: true,
                    render: (_: unknown, row: CreditClientListItem) => (
                        <Badge
                            id={`pos-client-remaining-${row.id}`}
                            text={row.remaining > 0 ? formatMoney(row.remaining) : tCredits('settled')}
                            type={row.remaining > 0 ? EBadgeType.warning : EBadgeType.success}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t, tCredits],
    );

    const totalRows = data?.meta?.total ?? 0;
    const hasActiveFilters = filter !== 'all' || Boolean(debouncedSearch) || sortSelection !== 'alpha_asc';

    return (
        <>
            {modalPortal(
                <CreditClientFormModal client={null} onSubmit={handleCreate} isLoading={createMutation.isPending} />,
            )}
            {exportPhonesModalPortal(
                <ExportClientPhonesModal initialSearch={debouncedSearch} />,
            )}
            <LayoutWrapper
                title={t('title')}
                subTitle={t('subtitle')}
                rightActions={
                    <Div className="flex items-center gap-2">
                        <Button
                            id="pos-clients-export-phones-btn"
                            type={EButtonType.secondary}
                            size={EButtonSize.medium}
                            iconPosition="left"
                            icon={{ name: IconComponentsEnum.filetext, size: ESize.sm, color: 'text-primary-600' }}
                            text={tPhoneExport('buttonLabel')}
                            onClick={() => openExportPhonesModal()}
                        />
                        <Button
                            id="pos-clients-entrance-qr-btn"
                            type={EButtonType.secondary}
                            size={EButtonSize.medium}
                            iconPosition="left"
                            icon={{ name: IconComponentsEnum.image, size: ESize.sm, color: 'text-primary-600' }}
                            text={t('entranceQr')}
                            isLoading={generatingQr}
                            loadingText={tCommon('preparing')}
                            onClick={() => void handleEntranceQr()}
                        />
                        <Button
                            id="pos-client-add-btn"
                            type={EButtonType.primary}
                            size={EButtonSize.medium}
                            iconPosition="left"
                            icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                            text={tCredits('createClient')}
                            onClick={() => openModal()}
                        />
                    </Div>
                }
                mainSection={
                    <Div className="space-y-4">
                        {/* Figures only; filtering is the segmented control under them. */}
                        <Div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <StatCard
                                icon={IconComponentsEnum.alert}
                                iconBg="bg-warning-50"
                                iconColor="text-warning-700"
                                label={tCredits('totalRemaining')}
                                value={summary ? formatMoney(summary.remaining) : '—'}
                                isLoading={summaryLoading}
                            />
                            <StatCard
                                icon={IconComponentsEnum.layers}
                                iconBg="bg-primary-50"
                                iconColor="text-primary-600"
                                label={tCredits('totalCredit')}
                                value={summary ? formatMoney(summary.totalCredit) : '—'}
                                isLoading={summaryLoading}
                            />
                            <StatCard
                                icon={IconComponentsEnum.checkCircle}
                                iconBg="bg-success-50"
                                iconColor="text-success-700"
                                label={tCredits('totalPaid')}
                                value={summary ? formatMoney(summary.totalPaid) : '—'}
                                isLoading={summaryLoading}
                            />
                            <StatCard
                                icon={IconComponentsEnum.users}
                                iconBg="bg-gray-100"
                                iconColor="text-gray-600"
                                label={tCredits('clientsWithBalance')}
                                value={summary ? String(summary.clientsWithBalance) : '—'}
                                isLoading={summaryLoading}
                            />
                        </Div>

                        <Tabs
                            variant="pills"
                            options={[
                                { value: 'all', label: t('allClients') },
                                {
                                    value: 'with_balance',
                                    label: summary?.clientsWithBalance
                                        ? `${t('withBalance')} (${summary.clientsWithBalance})`
                                        : t('withBalance'),
                                },
                                { value: 'settled', label: t('settled') },
                            ]}
                            value={filter}
                            onChange={(value) => {
                                setFilter(value as ClientFilter);
                                setPage(1);
                            }}
                            className="w-full sm:w-auto"
                        />

                        {/* Dedicated, Optimized Search & Dropdown Toolbar */}
                        <Div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-xs lg:flex-row lg:items-center lg:justify-between">
                            <Div className="relative w-full lg:flex-1 lg:max-w-md">
                                <Input
                                    id="pos-clients-search"
                                    leftIcon={IconComponentsEnum.search}
                                    rightIcon={search ? IconComponentsEnum.close : undefined}
                                    rightIconLabel={tCommon('clearSearch')}
                                    onRightIconClick={() => {
                                        setSearch('');
                                        setDebouncedSearch('');
                                    }}
                                    placeholder={t('searchPlaceholder')}
                                    aria-label={t('searchPlaceholder')}
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                            setSearch('');
                                            setDebouncedSearch('');
                                        }
                                        if (e.key === 'Enter') {
                                            setDebouncedSearch(search.trim());
                                        }
                                    }}
                                    size={EInputSize.medium}
                                    containerClassName="w-full"
                                />
                            </Div>

                            <Div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                                <Dropdown
                                    id="pos-clients-sort-dropdown"
                                    leftIcon={SORTS[sortSelection].icon}
                                    options={sortOptions}
                                    value={sortSelection}
                                    onChange={handleSortChange}
                                    size={EInputSize.medium}
                                    className={sortSelection !== 'alpha_asc' ? 'border-primary-300 bg-primary-50/25' : ''}
                                    containerClassName="w-full sm:w-56"
                                />
                                {hasActiveFilters ? (
                                    <Button
                                        id="pos-clients-reset-filters"
                                        type={EButtonType.secondary}
                                        size={EButtonSize.medium}
                                        iconPosition="left"
                                        icon={{ name: IconComponentsEnum.rotate, size: ESize.sm, color: 'text-gray-500' }}
                                        text={tCommon('reset')}
                                        onClick={() => {
                                            setSearch('');
                                            setDebouncedSearch('');
                                            setFilter('all');
                                            setSortSelection('alpha_asc');
                                            setPage(1);
                                        }}
                                    />
                                ) : null}
                            </Div>
                        </Div>

                        {/* Active Filter Chips / Result Counts */}
                        {hasActiveFilters ? (
                            <Div className="flex flex-wrap items-center gap-2 px-1">
                                <Label variant={EVariantLabel.caption} color="text-gray-500">
                                    {tCommon('filter')}:
                                </Label>
                                {debouncedSearch ? (
                                    <Badge
                                        id="pos-clients-active-search-badge"
                                        text={`"${debouncedSearch}"`}
                                        type={EBadgeType.primary}
                                        size={EBadgeSize.small}
                                        isDismissible
                                        onDismiss={() => {
                                            setSearch('');
                                            setDebouncedSearch('');
                                        }}
                                    />
                                ) : null}
                                {filter !== 'all' ? (
                                    <Badge
                                        id="pos-clients-active-filter-badge"
                                        text={filter === 'with_balance' ? t('withBalance') : t('settled')}
                                        type={filter === 'with_balance' ? EBadgeType.warning : EBadgeType.success}
                                        size={EBadgeSize.small}
                                        isDismissible
                                        onDismiss={() => {
                                            setFilter('all');
                                            setPage(1);
                                        }}
                                    />
                                ) : null}
                                {sortSelection !== 'alpha_asc' ? (
                                    <Badge
                                        id="pos-clients-active-sort-badge"
                                        text={t(SORTS[sortSelection].label as 'sortAlphaAsc')}
                                        type={EBadgeType.revprimary}
                                        size={EBadgeSize.small}
                                        isDismissible
                                        onDismiss={() => {
                                            setSortSelection('alpha_asc');
                                            setPage(1);
                                        }}
                                    />
                                ) : null}
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="ms-auto tabular-nums">
                                    {tCommon('showingRange', {
                                        from: totalRows === 0 ? 0 : (page - 1) * PER_PAGE + 1,
                                        to: Math.min(page * PER_PAGE, totalRows),
                                        total: totalRows,
                                    })}
                                </Label>
                            </Div>
                        ) : null}

                        {/* Table */}
                        {isError ? (
                            <ErrorState onRetry={() => void refetch()} />
                        ) : (
                            <OrganismTable<CreditClientListItem>
                                columns={columns}
                                rows={data?.data ?? []}
                                pageSize={PER_PAGE}
                                searchable={false}
                                sortConfig={{ key: sortBy === 'firstName' ? 'name' : sortBy, direction: sortOrder }}
                                onSort={(key, direction) => {
                                    if (key === 'name') setSortSelection(direction === 'asc' ? 'alpha_asc' : 'alpha_desc');
                                    else if (key === 'remaining') setSortSelection(direction === 'asc' ? 'debt_asc' : 'debt_desc');
                                    else if (key === 'createdAt') setSortSelection(direction === 'asc' ? 'created_asc' : 'created_desc');
                                    setPage(1);
                                }}
                                isLoading={isLoading}
                                isRefreshing={isPlaceholderData}
                                emptyMessage={hasActiveFilters ? t('noMatchingClients') : tCredits('emptyClients')}
                                page={page}
                                totalRows={totalRows}
                                onPageChange={setPage}
                                onClickRow={(row) => router.push(Routes.Pos.client(row.id))}
                            />
                        )}
                    </Div>
                }
            />
        </>
    );
}
