'use client';

import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Badge from '@/components/Primitives/Badge/Badge';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Div from '@/components/Primitives/Div/Div';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { EBadgeSize, EBadgeType, IconComponentsEnum } from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useRouter } from '@/i18n/navigation';
import { ITableAction, ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { formatMoney } from '@/lib/money';
import { Routes } from '@/lib/routes';
import {
    fetchStudentSpaceStudents,
    fetchStudentSpaceSummary,
    type StudentAccountStatus,
    type StudentSpaceListRow,
} from '@/lib/student-admin-api';

/** The ready-made rankings of the "Sort by" list; column headers sort too. */
const SORTS = [
    { key: 'newest', value: 'createdAt:desc' },
    { key: 'oldest', value: 'createdAt:asc' },
    { key: 'name', value: 'firstName:asc' },
    { key: 'points', value: 'points:desc' },
    { key: 'totalSpent', value: 'totalSpent:desc' },
    { key: 'visits', value: 'visits:desc' },
] as const;

function formatJoined(value: string, locale: string): string {
    return new Date(value).toLocaleDateString(locale === 'ar' ? 'ar-u-nu-latn' : locale, { dateStyle: 'medium' });
}

export default function StudentSpaceAdminPage() {
    const t = useTranslations('admin.studentSpace');
    const tCommon = useTranslations('common');
    const tStatus = useTranslations('status');
    const locale = useLocale();
    const formatPoints = useFormatPoints();
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    const [searchValue, setSearchValue] = useState('');
    const search = useDebouncedValue(searchValue.trim());
    const [page, setPage] = useState(1);
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Calendar);
    }, [isAdmin, router]);

    const summaryQuery = useQuery({
        queryKey: ['student-space-summary'],
        queryFn: fetchStudentSpaceSummary,
        enabled: isAdmin,
    });

    const listQuery = useQuery({
        queryKey: ['student-space-students', page, search, sortBy, sortOrder],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchStudentSpaceStudents({
                page,
                perPage: 10,
                search: search || undefined,
                sortBy,
                sortOrder,
            }),
        enabled: isAdmin,
    });

    const summary = summaryQuery.data;
    const rows = listQuery.data?.data ?? [];
    const totalRows = listQuery.data?.meta?.total ?? 0;

    const columns = useMemo(
        (): ITableColumn<StudentSpaceListRow>[] => [
            {
                headerElement: {
                    value: 'firstName',
                    label: tCommon('name'),
                    sortable: true,
                    width: '240px',
                    mobile: 'primary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell
                            mainText={`${row.firstName} ${row.lastName}`}
                            supportingText={row.email}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'phone',
                    label: tCommon('phone'),
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={row.phone || '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'points',
                    label: t('columns.points'),
                    sortable: true,
                    width: '120px',
                    mobile: 'primary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={formatPoints(row.points)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'monthlyPoints',
                    label: t('columns.monthly'),
                    sortable: true,
                    width: '140px',
                    mobile: 'secondary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={formatPoints(row.monthlyPoints)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'totalSpent',
                    label: t('columns.spent'),
                    sortable: true,
                    width: '140px',
                    mobile: 'secondary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={formatMoney(row.totalSpent)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'monthlySpent',
                    label: t('columns.spentMonth'),
                    sortable: true,
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={formatMoney(row.monthlySpent)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'visits',
                    label: t('columns.visits'),
                    sortable: true,
                    width: '100px',
                    mobile: 'secondary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={String(row.visits)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: tCommon('status'),
                    sortable: true,
                    width: '120px',
                    mobile: 'primary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <Badge
                            id={`student-status-${row.id}`}
                            text={row.status === 'ACTIVE' ? tStatus('active') : tStatus('inactive')}
                            type={statusColor(row.status)}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'createdAt',
                    label: t('columns.joined'),
                    sortable: true,
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: StudentSpaceListRow) => (
                        <OrganismTable.Cell mainText={formatJoined(row.createdAt, locale)} />
                    ),
                },
            },
        ],
        [formatPoints, locale, t, tCommon, tStatus],
    );

    const actions = useMemo(
        (): ITableAction<StudentSpaceListRow>[] => [
            {
                label: t('open'),
                iconName: IconComponentsEnum.eye,
                onClick: (row) => router.push(Routes.StudentSpace.show(row.id)),
            },
        ],
        [router, t],
    );

    if (!isAdmin) return null;

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={
                <Div className="flex flex-col gap-6">
                    <Div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        <StatCard
                            icon={IconComponentsEnum.users}
                            iconBg="bg-primary-50"
                            iconColor="text-primary-600"
                            label={t('stats.accounts')}
                            value={summary ? String(summary.accounts) : '—'}
                            isLoading={summaryQuery.isLoading}
                        />
                        <StatCard
                            icon={IconComponentsEnum.userCheck}
                            iconBg="bg-success-50"
                            iconColor="text-success-700"
                            label={t('stats.active')}
                            value={summary ? String(summary.active) : '—'}
                            isLoading={summaryQuery.isLoading}
                        />
                        <StatCard
                            icon={IconComponentsEnum.plus}
                            iconBg="bg-accent-50"
                            iconColor="text-accent-600"
                            label={t('stats.joined')}
                            value={summary ? String(summary.joinedThisMonth) : '—'}
                            isLoading={summaryQuery.isLoading}
                        />
                        <StatCard
                            icon={IconComponentsEnum.star}
                            iconBg="bg-warning-50"
                            iconColor="text-warning-700"
                            label={t('stats.points')}
                            value={summary ? formatPoints(summary.pointsInCirculation) : '—'}
                            isLoading={summaryQuery.isLoading}
                        />
                        <StatCard
                            icon={IconComponentsEnum.arrowRight}
                            iconBg="bg-success-50"
                            iconColor="text-success-700"
                            label={t('stats.earned')}
                            value={summary ? formatPoints(summary.earnedThisMonth) : '—'}
                            isLoading={summaryQuery.isLoading}
                        />
                        <StatCard
                            icon={IconComponentsEnum.gift}
                            iconBg="bg-primary-50"
                            iconColor="text-primary-600"
                            label={t('stats.spent')}
                            value={summary ? formatPoints(summary.spentThisMonth) : '—'}
                            isLoading={summaryQuery.isLoading}
                        />
                    </Div>

                    <Div className="flex">
                        <Dropdown
                            leftIcon="filter"
                            placeholder={t('filters.sortBy')}
                            options={SORTS.map((sort) => ({ value: sort.value, label: t(`filters.${sort.key}`) }))}
                            value={`${sortBy}:${sortOrder}`}
                            onChange={(value) => {
                                if (typeof value !== 'string') return;
                                const [key, direction] = value.split(':');
                                setSortBy(key);
                                setSortOrder(direction === 'asc' ? 'asc' : 'desc');
                                setPage(1);
                            }}
                            containerClassName="w-full sm:w-64"
                        />
                    </Div>

                    <OrganismTable<StudentSpaceListRow>
                        columns={columns}
                        rows={rows}
                        pageSize={10}
                        searchable
                        searchValue={searchValue}
                        onSearchChange={(value) => {
                            setSearchValue(value);
                            setPage(1);
                        }}
                        placeholder={tCommon('search')}
                        actions={actions}
                        isLoading={listQuery.isLoading}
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

function statusColor(status: StudentAccountStatus): EBadgeType {
    return status === 'ACTIVE' ? EBadgeType.success : EBadgeType.error;
}
