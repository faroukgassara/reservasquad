'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Div from '@/components/Primitives/Div/Div';
import { fetchAuditLogs, type AuditLogRecord } from '@/lib/audit-log-api';
import { useAuthorization } from '@/hooks/useAuthorization';
import { Routes } from '@/lib/routes';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

function formatDate(value: string): string {
    return new Date(value).toLocaleString('fr-FR', {
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

function actionLabel(
    t: ReturnType<typeof useTranslations<'admin.auditLog'>>,
    action: string,
): string {
    const known = [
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
    if ((known as readonly string[]).includes(action)) {
        return t(`actions.${action as (typeof known)[number]}`);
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

    const [page, setPage] = useState(1);
    const [entityType, setEntityType] = useState('');
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    useEffect(() => {
        if (!isAdmin) {
            router.replace(Routes.Calendar);
        }
    }, [isAdmin, router]);

    const { data, isLoading } = useQuery({
        queryKey: ['audit-log', page, entityType, sortBy, sortOrder],
        queryFn: () =>
            fetchAuditLogs({
                page,
                perPage: 20,
                entityType: entityType || undefined,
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
                    <Div className="w-full sm:w-56">
                        <Dropdown
                            label={t('filterEntity')}
                            options={entityTypeOptions}
                            value={entityType}
                            onChange={(value) => {
                                if (typeof value === 'string') {
                                    setEntityType(value);
                                    setPage(1);
                                }
                            }}
                        />
                    </Div>

                    <OrganismTable<AuditLogRecord>
                        columns={columns}
                        rows={rows}
                        pageSize={20}
                        searchable={false}
                        isLoading={isLoading}
                        emptyMessage={t('empty')}
                        page={page}
                        totalRows={totalRows}
                        onPageChange={setPage}
                        sortConfig={{ key: sortBy, direction: sortOrder }}
                        onSort={(key, direction) => {
                            setSortBy(key);
                            setSortOrder(direction);
                            setPage(1);
                        }}
                    />
                </Div>
            }
        />
    );
}
