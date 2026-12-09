'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from '@/i18n/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Div from '@/components/Primitives/Div/Div';
import Input from '@/components/Primitives/Input/Input';
import FilterChips, { type IFilterChip } from '@/components/Organisms/FilterChips/FilterChips';
import { EInputType } from '@/Enum/Enum';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { fetchUsers } from '@/lib/user-api';
import { fetchAuditLogs, type AuditLogRecord } from '@/lib/audit-log-api';
import { useAuthorization } from '@/hooks/useAuthorization';
import { Routes } from '@/lib/routes';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { formatDateNumeric, formatDateTimeNumeric } from '@/lib/date-utils';

function formatDate(value: string): string {
    return formatDateTimeNumeric(value);
}

const ACTIONS = [
    'CREATE',
    'UPDATE',
    'DELETE',
    'CANCEL',
    'BULK_PAID',
    'BULK_DELETE',
    'SERIES_CREATE',
    'RESTORE',
    'HARD_DELETE',
] as const;

// A day picked in the filter covers that whole day on this device.
const dayBound = (day: string, time: string) => {
    const date = new Date(`${day}T${time}`);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

function actionLabel(
    t: ReturnType<typeof useTranslations<'admin.auditLog'>>,
    action: string,
): string {
    if ((ACTIONS as readonly string[]).includes(action)) {
        return t(`actions.${action as (typeof ACTIONS)[number]}`);
    }
    return action;
}

function entityLabel(
    t: ReturnType<typeof useTranslations<'admin.auditLog'>>,
    entityType: string,
): string {
    const known = [
        'RESERVATION',
        'DAILY_INCOME',
        'INCOME_LINE',
        'CREDIT',
        'POS_PRODUCT',
        'POS_CATEGORY',
        'POS_SESSION',
        'POS_ORDER',
        'POS_SUBSCRIPTION',
        'POS_SALE_ORDER',
        'POS_INVOICE',
        'FEEDBACK',
        'ANNOUNCEMENT',
        'IN_APP_MESSAGE',
    ] as const;
    if ((known as readonly string[]).includes(entityType)) {
        return t(`entities.${entityType as (typeof known)[number]}`);
    }
    return entityType;
}

function userLabel(row: AuditLogRecord): string {
    if (!row.user) return '—';
    return `${row.user.firstName} ${row.user.lastName}`.trim() || row.user.email;
}


export default function AuditLogPage() {
    const t = useTranslations('admin.auditLog');
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    const { filters, update, reset } = useUrlFilters({
        page: '1',
        entity: '',
        action: '',
        user: '',
        from: '',
        to: '',
        sortBy: 'createdAt',
        sortOrder: 'desc',
    });
    const page = Math.max(1, Number(filters.page) || 1);
    const sortOrder = filters.sortOrder === 'asc' ? 'asc' : 'desc';
    const { sortBy, entity: entityType, action, user: userId, from, to } = filters;
    const setFilter = (patch: Partial<typeof filters>) => update({ page: '1', ...patch });

    useEffect(() => {
        if (!isAdmin) {
            router.replace(Routes.Calendar);
        }
    }, [isAdmin, router]);

    const { data, isLoading } = useQuery({
        queryKey: ['audit-log', page, entityType, action, userId, from, to, sortBy, sortOrder],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchAuditLogs({
                page,
                perPage: 20,
                entityType: entityType || undefined,
                action: action || undefined,
                userId: userId || undefined,
                from: from ? dayBound(from, '00:00:00') : undefined,
                to: to ? dayBound(to, '23:59:59.999') : undefined,
                sortBy,
                sortOrder,
            }),
        enabled: isAdmin,
        staleTime: 0,
        refetchOnMount: 'always',
    });

    const rows = data?.data ?? [];
    const totalRows = data?.meta.total ?? 0;

    const entityTypeOptions = useMemo(
        () => [
            { value: '', label: t('entities.all') },
            { value: 'RESERVATION', label: t('entities.RESERVATION') },
            { value: 'DAILY_INCOME', label: t('entities.DAILY_INCOME') },
            { value: 'INCOME_LINE', label: t('entities.INCOME_LINE') },
            { value: 'CREDIT', label: t('entities.CREDIT') },
            { value: 'POS_ORDER', label: t('entities.POS_ORDER') },
            { value: 'POS_SUBSCRIPTION', label: t('entities.POS_SUBSCRIPTION') },
            { value: 'POS_SALE_ORDER', label: t('entities.POS_SALE_ORDER') },
            { value: 'POS_INVOICE', label: t('entities.POS_INVOICE') },
            { value: 'POS_SESSION', label: t('entities.POS_SESSION') },
            { value: 'POS_PRODUCT', label: t('entities.POS_PRODUCT') },
            { value: 'POS_CATEGORY', label: t('entities.POS_CATEGORY') },
            { value: 'FEEDBACK', label: t('entities.FEEDBACK') },
            { value: 'ANNOUNCEMENT', label: t('entities.ANNOUNCEMENT') },
            { value: 'IN_APP_MESSAGE', label: t('entities.IN_APP_MESSAGE') },
        ],
        [t],
    );

    const actionOptions = useMemo(
        () => [
            { value: '', label: t('allActions') },
            ...ACTIONS.map((value) => ({ value, label: t(`actions.${value}`) })),
        ],
        [t],
    );

    const { data: users } = useQuery({
        queryKey: ['audit-log-users'],
        queryFn: () => fetchUsers({ perPage: 100 }),
        enabled: isAdmin,
    });
    const userOptions = useMemo(
        () => [
            { value: '', label: t('allUsers') },
            ...(users?.data ?? [])
                .filter((u) => u.role === 'ADMIN' || u.role === 'USER')
                .map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName}`.trim() || u.email })),
        ],
        [users, t],
    );

    const labelOf = (options: { value: string; label: string }[], value: string) =>
        options.find((option) => option.value === value)?.label ?? value;
    const chips: IFilterChip[] = [
        entityType && {
            key: 'entity',
            label: labelOf(entityTypeOptions, entityType),
            onRemove: () => setFilter({ entity: '' }),
        },
        action && { key: 'action', label: labelOf(actionOptions, action), onRemove: () => setFilter({ action: '' }) },
        userId && { key: 'user', label: labelOf(userOptions, userId), onRemove: () => setFilter({ user: '' }) },
        from && {
            key: 'from',
            label: `${t('from')} : ${formatDateNumeric(from)}`,
            onRemove: () => setFilter({ from: '' }),
        },
        to && { key: 'to', label: `${t('to')} : ${formatDateNumeric(to)}`, onRemove: () => setFilter({ to: '' }) },
    ].filter(Boolean) as IFilterChip[];

    const columns = useMemo(
        (): ITableColumn<AuditLogRecord>[] => [
            {
                headerElement: {
                    value: 'createdAt',
                    label: t('columns.date'),
                    sortable: true,
                    width: '170px',
                    mobile: 'secondary',
                    render: (_: unknown, row: AuditLogRecord) => (
                        <OrganismTable.Cell mainText={formatDate(row.createdAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'user',
                    label: t('columns.user'),
                    width: '180px',
                    mobile: 'secondary',
                    render: (_: unknown, row: AuditLogRecord) => (
                        <OrganismTable.Cell mainText={userLabel(row)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'action',
                    label: t('columns.action'),
                    sortable: true,
                    width: '140px',
                    mobile: 'secondary',
                    render: (_: unknown, row: AuditLogRecord) => (
                        <OrganismTable.Cell mainText={actionLabel(t, row.action)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'entityType',
                    label: t('columns.entity'),
                    sortable: true,
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: AuditLogRecord) => (
                        <OrganismTable.Cell mainText={entityLabel(t, row.entityType)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'summary',
                    label: t('columns.summary'),
                    mobile: 'primary',
                    render: (_: unknown, row: AuditLogRecord) => (
                        <div
                            className="flex min-w-0 items-center px-4 py-2.5 max-w-2xl"
                            title={row.summary || ''}
                        >
                            <span className="text-sm text-gray-900 leading-snug whitespace-normal break-words font-medium">
                                {row.summary || '—'}
                            </span>
                        </div>
                    ),
                },
            },
        ],
        [t],
    );

    if (!isAdmin) {
        return null;
    }

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={
                <Div className="min-h-full space-y-4">
                    <Div className="grid gap-3 sm:grid-cols-2 laptop:grid-cols-5">
                        <Dropdown
                            label={t('filterEntity')}
                            options={entityTypeOptions}
                            value={entityType}
                            onChange={(value) => setFilter({ entity: String(value) })}
                        />
                        <Dropdown
                            label={t('columns.action')}
                            options={actionOptions}
                            value={action}
                            onChange={(value) => setFilter({ action: String(value) })}
                        />
                        <Dropdown
                            label={t('columns.user')}
                            options={userOptions}
                            value={userId}
                            onChange={(value) => setFilter({ user: String(value) })}
                            searchable
                        />
                        <Input
                            id="audit-log-from"
                            type={EInputType.date}
                            label={t('from')}
                            value={from}
                            onChange={(e) => setFilter({ from: e.target.value })}
                        />
                        <Input
                            id="audit-log-to"
                            type={EInputType.date}
                            label={t('to')}
                            value={to}
                            onChange={(e) => setFilter({ to: e.target.value })}
                        />
                    </Div>
                    <FilterChips chips={chips} onReset={reset} />

                    <OrganismTable<AuditLogRecord>
                        columns={columns}
                        rows={rows}
                        pageSize={20}
                        searchable={false}
                        isLoading={isLoading}
                        emptyMessage={t('empty')}
                        page={page}
                        totalRows={totalRows}
                        onPageChange={(next) => update({ page: String(next) })}
                        sortConfig={{ key: sortBy, direction: sortOrder }}
                        onSort={(key, direction) => setFilter({ sortBy: key, sortOrder: direction })}
                    />
                </Div>
            }
        />
    );
}
