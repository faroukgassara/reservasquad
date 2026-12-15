'use client';

import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import ProfessorPasswordModal from '@/components/Modals/ProfessorPasswordModal/ProfessorPasswordModal';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { EBadgeSize, EBadgeType, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useRouter } from '@/i18n/navigation';
import { ITableAction, ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import {
    fetchTeacherPortalAccounts,
    fetchTeacherPortalSummary,
    inviteProfessorToPortal,
    setProfessorPortalPassword,
    type ProfessorPortalAccess,
    type TeacherPortalAccount,
} from '@/lib/professor-api';
import { Routes } from '@/lib/routes';

const PER_PAGE = 10;
type AccessFilter = 'ALL' | ProfessorPortalAccess;

const ACCESS_BADGE: Record<ProfessorPortalAccess, EBadgeType> = {
    ACTIVE: EBadgeType.success,
    INVITED: EBadgeType.warning,
    NONE: EBadgeType.primary,
};

export default function TeacherSpacePage() {
    const t = useTranslations('teacherSpace');
    const tProfessors = useTranslations('admin.professors');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    const [filter, setFilter] = useState<AccessFilter>('ALL');
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search.trim());
    const [page, setPage] = useState(1);
    const [passwordFor, setPasswordFor] = useState<TeacherPortalAccount | null>(null);
    const { openModal, closeModal, modalPortal } = useModal({ closeCallBack: () => setPasswordFor(null) });

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Calendar);
    }, [isAdmin, router]);

    const summaryQuery = useQuery({
        queryKey: ['teacher-space-summary'],
        queryFn: fetchTeacherPortalSummary,
        enabled: isAdmin,
    });

    const listQuery = useQuery({
        queryKey: ['teacher-space-accounts', page, debouncedSearch, filter],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchTeacherPortalAccounts({
                page,
                perPage: PER_PAGE,
                search: debouncedSearch || undefined,
                access: filter === 'ALL' ? undefined : filter,
            }),
        enabled: isAdmin,
    });

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['teacher-space-summary'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-space-accounts'] });
    };

    const inviteMutation = useMutation({
        mutationFn: (row: TeacherPortalAccount) => inviteProfessorToPortal(row.id),
        onSuccess: ({ email }) => {
            openToast(tCommon('success'), tProfessors('portalInviteSent', { email }), { type: EToastType.SUCCESS });
            refresh();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message || tProfessors('portalInviteError'), { type: EToastType.ERROR }),
    });

    const passwordMutation = useMutation({
        mutationFn: ({ id, password }: { id: string; password: string }) => setProfessorPortalPassword(id, password),
        onSuccess: () => {
            closeModal();
            openToast(tCommon('success'), tProfessors('portalPasswordUpdated'), { type: EToastType.SUCCESS });
            refresh();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message || tProfessors('portalPasswordError'), { type: EToastType.ERROR }),
    });

    const columns = useMemo(
        (): ITableColumn<TeacherPortalAccount>[] => [
            {
                headerElement: {
                    value: 'lastName',
                    label: tCommon('name'),
                    width: '260px',
                    mobile: 'primary',
                    render: (_: unknown, row: TeacherPortalAccount) => (
                        <OrganismTable.Cell
                            mainText={`${row.firstName} ${row.lastName}`}
                            supportingText={row.email ?? t('noEmail')}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'specialty',
                    label: t('columns.specialty'),
                    width: '160px',
                    mobile: 'secondary',
                    render: (_: unknown, row: TeacherPortalAccount) => (
                        <OrganismTable.Cell mainText={row.specialty || '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'phone',
                    label: tCommon('phone'),
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: TeacherPortalAccount) => <OrganismTable.Cell mainText={row.phone || '—'} />,
                },
            },
            {
                headerElement: {
                    value: 'portalAccess',
                    label: t('columns.access'),
                    width: '150px',
                    mobile: 'primary',
                    render: (_: unknown, row: TeacherPortalAccount) => (
                        <Badge
                            id={`teacher-access-${row.id}`}
                            text={t(`access.${row.portalAccess}`)}
                            type={ACCESS_BADGE[row.portalAccess]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'portalBookings',
                    label: t('columns.bookings'),
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: TeacherPortalAccount) => (
                        <OrganismTable.Cell mainText={String(row.portalBookings)} />
                    ),
                },
            },
        ],
        [t, tCommon],
    );

    const invitePending = inviteMutation.isPending;
    const invite = inviteMutation.mutate;
    const actions = useMemo(
        (): ITableAction<TeacherPortalAccount>[] => [
            {
                label: t('open'),
                iconName: IconComponentsEnum.eye,
                onClick: (row) => router.push(Routes.TeacherSpace.show(row.id)),
            },
            {
                label: t('invite'),
                iconName: IconComponentsEnum.message,
                isVisible: (row) => row.portalAccess === 'NONE' && Boolean(row.email),
                onClick: (row) => {
                    if (!invitePending) invite(row);
                },
            },
            {
                label: tProfessors('portalResend'),
                iconName: IconComponentsEnum.message,
                isVisible: (row) => row.portalAccess === 'INVITED' && Boolean(row.email),
                onClick: (row) => {
                    if (!invitePending) invite(row);
                },
            },
            {
                label: tProfessors('portalChangePassword'),
                iconName: IconComponentsEnum.lock,
                isVisible: (row) => row.portalAccess !== 'NONE',
                onClick: (row) => {
                    setPasswordFor(row);
                    openModal();
                },
            },
        ],
        [invite, invitePending, openModal, router, t, tProfessors],
    );

    if (!isAdmin) return null;

    const summary = summaryQuery.data;
    const stat = (value: number | undefined) => (value === undefined ? '—' : String(value));
    const stats = [
        { key: 'teachers', value: summary?.teachers, icon: IconComponentsEnum.users, bg: 'bg-primary-50', color: 'text-primary-600' },
        { key: 'active', value: summary?.active, icon: IconComponentsEnum.userCheck, bg: 'bg-success-50', color: 'text-success-700' },
        { key: 'invited', value: summary?.invited, icon: IconComponentsEnum.message, bg: 'bg-warning-50', color: 'text-warning-700' },
        { key: 'withoutAccount', value: summary?.withoutAccount, icon: IconComponentsEnum.lock, bg: 'bg-accent-50', color: 'text-accent-600' },
        { key: 'bookings', value: summary?.bookings, icon: IconComponentsEnum.calendar, bg: 'bg-primary-50', color: 'text-primary-600' },
    ] as const;

    return (
        <>
            {modalPortal(
                passwordFor ? (
                    <ProfessorPasswordModal
                        professorName={`${passwordFor.firstName} ${passwordFor.lastName}`}
                        email={passwordFor.email}
                        isLoading={passwordMutation.isPending}
                        onSubmit={(password) => passwordMutation.mutate({ id: passwordFor.id, password })}
                    />
                ) : null,
            )}
            <LayoutWrapper
                title={t('title')}
                subTitle={t('subtitle')}
                mainSection={
                    <Div className="flex flex-col gap-6">
                        <Div className="grid gap-3 sm:grid-cols-2 laptop:grid-cols-3 xl:grid-cols-5">
                            {stats.map((item) => (
                                <StatCard
                                    key={item.key}
                                    icon={item.icon}
                                    iconBg={item.bg}
                                    iconColor={item.color}
                                    label={t(`stats.${item.key}`)}
                                    value={stat(item.value)}
                                    isLoading={summaryQuery.isLoading}
                                />
                            ))}
                        </Div>

                        <Tabs
                            variant="pills"
                            options={(['ALL', 'ACTIVE', 'INVITED', 'NONE'] as const).map((value) => ({
                                value,
                                label: t(`filters.${value}`),
                            }))}
                            value={filter}
                            onChange={(value) => {
                                setFilter(value as AccessFilter);
                                setPage(1);
                            }}
                            className="w-full sm:w-auto"
                        />

                        <OrganismTable<TeacherPortalAccount>
                            columns={columns}
                            actions={actions}
                            rows={listQuery.data?.data ?? []}
                            pageSize={PER_PAGE}
                            searchable
                            searchValue={search}
                            onSearchChange={(value) => {
                                setSearch(value);
                                setPage(1);
                            }}
                            placeholder={tCommon('search')}
                            isLoading={listQuery.isLoading}
                            isRowBusy={(row) => invitePending && inviteMutation.variables?.id === row.id}
                            isRefreshing={listQuery.isPlaceholderData}
                            emptyMessage={t('empty')}
                            page={page}
                            totalRows={listQuery.data?.meta.total ?? 0}
                            onPageChange={setPage}
                            onClickRow={(row) => router.push(Routes.TeacherSpace.show(row.id))}
                        />
                    </Div>
                }
            />
        </>
    );
}
