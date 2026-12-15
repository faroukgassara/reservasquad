'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import OrganismProfessorRanking from '@/components/Organisms/OrganismProfessorRanking/OrganismProfessorRanking';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import ExportProfessorPhonesModal from '@/components/Modals/ExportProfessorPhonesModal/ExportProfessorPhonesModal';
import ProfessorFormModal, {
    type ProfessorFormValues,
} from '@/components/Modals/ProfessorFormModal/ProfessorFormModal';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { Routes } from '@/lib/routes';
import {
    createProfessor,
    deleteProfessor,
    fetchProfessors,
    fetchProfessorStats,
    updateProfessor,
    type ProfessorRecord,
} from '@/lib/professor-api';
import { formatMoney } from '@/lib/reservation-api';
import {
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { ITableAction, ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

type ModalState =
    | { type: 'form'; professor: ProfessorRecord | null }
    | { type: 'delete'; professor: ProfessorRecord }
    | null;

type ProfessorsTab = 'list' | 'ranking';

export default function ProfessorsAdminPage() {
    const t = useTranslations('admin.professors');
    const tCommon = useTranslations('common');
    const tPhoneExport = useTranslations('phoneExport');
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const canManage = isAllowed({ anyRoles: ['ADMIN', 'USER'] });
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const [searchValue, setSearchValue] = useState('');
    const [page, setPage] = useState(1);
    const [modalState, setModalState] = useState<ModalState>(null);
    const [tab, setTab] = useState<ProfessorsTab>('list');
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal: openExportPhonesModal, modalPortal: exportPhonesModalPortal } = useModal();
    const { openModal, closeModal, modalPortal } = useModal({
        closeCallBack: () => setModalState(null),
    });

    useEffect(() => {
        if (!canManage) router.replace(Routes.Calendar);
    }, [canManage, router]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- URL is only readable after hydration
        if (new URLSearchParams(window.location.search).get('tab') === 'ranking') setTab('ranking');
    }, []);

    const changeTab = (next: ProfessorsTab) => {
        setTab(next);
        const params = new URLSearchParams(window.location.search);
        if (next === 'ranking') params.set('tab', 'ranking');
        else params.delete('tab');
        const query = params.toString();
        window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
    };

    const tabOptions = useMemo(
        () => [
            { value: 'list', label: t('tabList') },
            { value: 'ranking', label: t('tabRanking') },
        ],
        [t],
    );

    const debouncedSearch = useDebouncedValue(searchValue);
    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['professors', page, debouncedSearch],
        queryFn: () => fetchProfessors({ page, perPage: 10, search: debouncedSearch || undefined }),
        placeholderData: keepPreviousData,
        enabled: canManage && tab === 'list',
    });
    // Totals come from the server: the list only holds ten rows.
    const { data: stats, isLoading: statsLoading } = useQuery({
        queryKey: ['professors', 'stats'],
        queryFn: fetchProfessorStats,
        enabled: canManage && tab === 'list',
    });

    const invalidateProfessors = () => {
        queryClient.invalidateQueries({ queryKey: ['professors'] });
        queryClient.invalidateQueries({ queryKey: ['professors-options'] });
    };

    const createMutation = useMutation({
        mutationFn: createProfessor,
        onSuccess: () => {
            invalidateProfessors();
            openToast(tCommon('success'), t('created'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateProfessor>[1] }) =>
            updateProfessor(id, body),
        onSuccess: () => {
            invalidateProfessors();
            openToast(tCommon('success'), t('updated'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const deleteMutation = useMutation({
        mutationFn: deleteProfessor,
        onSuccess: () => {
            invalidateProfessors();
            openToast(tCommon('success'), t('deleted'), { type: EToastType.SUCCESS });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const rows = data?.data ?? [];
    const totalRows = data?.meta?.total ?? 0;

    const handleFormSubmit = useCallback(
        async (values: ProfessorFormValues) => {
            const specialPrice = values.specialPrice.trim()
                ? Number(values.specialPrice)
                : null;
            const payload = {
                firstName: values.firstName.trim(),
                lastName: values.lastName.trim(),
                email: values.email.trim() || undefined,
                phone: values.phone.trim() || undefined,
                specialty: values.specialty.trim() || undefined,
                ...(modalState?.type === 'form' && modalState.professor
                    ? { specialPrice }
                    : specialPrice != null
                      ? { specialPrice }
                      : {}),
            };
            if (modalState?.type === 'form' && modalState.professor) {
                await updateMutation.mutateAsync({ id: modalState.professor.id, body: payload });
                return;
            }
            await createMutation.mutateAsync(payload);
        },
        [createMutation, modalState, updateMutation],
    );

    const columns = useMemo(
        (): ITableColumn<ProfessorRecord>[] => [
            {
                headerElement: {
                    value: 'name',
                    label: tCommon('name'),
                    mobile: 'primary',
                    render: (_: unknown, row: ProfessorRecord) => (
                        <OrganismTable.Cell
                            mainText={`${row.firstName} ${row.lastName}`}
                            supportingText={row.specialty ?? undefined}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'email',
                    label: t('email'),
                    mobile: 'secondary',
                    render: (_: unknown, row: ProfessorRecord) => (
                        <OrganismTable.Cell mainText={row.email ?? '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'phone',
                    label: t('phone'),
                    mobile: 'secondary',
                    render: (_: unknown, row: ProfessorRecord) => (
                        <OrganismTable.Cell mainText={row.phone ?? '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'specialPrice',
                    label: t('specialPrice'),
                    mobile: 'secondary',
                    render: (_: unknown, row: ProfessorRecord) => (
                        <OrganismTable.Cell
                            mainText={
                                row.specialPrice != null ? formatMoney(row.specialPrice) : '—'
                            }
                        />
                    ),
                },
            },
        ],
        [t, tCommon],
    );

    const actions = useMemo((): ITableAction<ProfessorRecord>[] => {
        const items: ITableAction<ProfessorRecord>[] = [
            {
                label: t('reservations'),
                iconName: IconComponentsEnum.eye,
                onClick: (row) => {
                    router.push(Routes.Professors.show(row.id));
                },
            },
            {
                label: tCommon('edit'),
                iconName: IconComponentsEnum.edit,
                onClick: (row) => {
                    setModalState({ type: 'form', professor: row });
                    openModal();
                },
            },
        ];
        if (isAdmin) {
            items.push({
                label: tCommon('delete'),
                iconName: IconComponentsEnum.trash,
                onClick: (row) => {
                    setModalState({ type: 'delete', professor: row });
                    openModal();
                },
            });
        }
        return items;
    }, [isAdmin, openModal, router, t, tCommon]);

    const renderModalContent = () => {
        if (modalState?.type === 'delete') {
            return (
                <ConfirmationModal
                    title={tCommon('delete')}
                    description={t('deleteConfirm')}
                    submitBtnText={tCommon('delete')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => deleteMutation.mutate(modalState.professor.id)}
                    isLoading={deleteMutation.isPending}
                    danger
                    itemName={`${modalState.professor.firstName} ${modalState.professor.lastName}`}
                />
            );
        }
        if (modalState?.type === 'form') {
            return (
                <ProfessorFormModal
                    mode={modalState.professor ? 'edit' : 'create'}
                    professor={modalState.professor}
                    onSubmit={handleFormSubmit}
                    isLoading={createMutation.isPending || updateMutation.isPending}
                />
            );
        }
        return null;
    };

    if (!canManage) return null;

    return (
        <>
            {modalPortal(renderModalContent())}
            {exportPhonesModalPortal(<ExportProfessorPhonesModal initialSearch={searchValue} />)}
            <LayoutWrapper
                title={t('title')}
                subTitle={t('subtitle')}
                mainSection={
                    <div className="flex min-h-full flex-col gap-4">
                        <Tabs
                            variant="pills"
                            options={tabOptions}
                            value={tab}
                            onChange={(value) => {
                                if (value === 'list' || value === 'ranking') changeTab(value);
                            }}
                            className="w-fit"
                        />
                        {tab === 'ranking' ? (
                            <OrganismProfessorRanking />
                        ) : (
                            <>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 laptop:grid-cols-3">
                                    <StatCard
                                        icon={IconComponentsEnum.users}
                                        iconBg="bg-primary-50"
                                        iconColor="text-primary-600"
                                        label={t('totalProfessors')}
                                        value={stats ? String(stats.count) : '—'}
                                        isLoading={statsLoading}
                                    />
                                    <StatCard
                                        icon={IconComponentsEnum.sparkles}
                                        iconBg="bg-accent-50"
                                        iconColor="text-accent-600"
                                        label={t('withSpecialty')}
                                        value={stats ? String(stats.withSpecialty) : '—'}
                                        isLoading={statsLoading}
                                    />
                                    <StatCard
                                        icon={IconComponentsEnum.star}
                                        iconBg="bg-warning-50"
                                        iconColor="text-warning-600"
                                        label={t('withCustomRate')}
                                        value={stats ? String(stats.withSpecialPrice) : '—'}
                                        isLoading={statsLoading}
                                    />
                                </div>
                                {isError ? <ErrorState onRetry={() => void refetch()} /> : null}
                                <OrganismTable<ProfessorRecord>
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
                                    isLoading={isLoading}
                                    isRefreshing={isPlaceholderData}
                                    emptyMessage={tCommon('empty')}
                                    page={page}
                                    totalRows={totalRows}
                                    onPageChange={setPage}
                                    primaryAction={
                                        <div className="flex items-center gap-2">
                                            <Button
                                                id="professors-export-phones-btn"
                                                type={EButtonType.secondary}
                                                size={EButtonSize.medium}
                                                iconPosition="left"
                                                icon={{
                                                    name: IconComponentsEnum.filetext,
                                                    size: ESize.sm,
                                                    color: 'text-primary-600',
                                                }}
                                                text={tPhoneExport('buttonLabel')}
                                                onClick={() => openExportPhonesModal()}
                                            />
                                            <Button
                                                id="professors-add-btn"
                                                type={EButtonType.primary}
                                                size={EButtonSize.medium}
                                                iconPosition="left"
                                                icon={{
                                                    name: IconComponentsEnum.plus,
                                                    size: ESize.sm,
                                                    color: 'text-white',
                                                }}
                                                text={t('create')}
                                                onClick={() => {
                                                    setModalState({ type: 'form', professor: null });
                                                    openModal();
                                                }}
                                            />
                                        </div>
                                    }
                                />
                            </>
                        )}
                    </div>
                }
            />
        </>
    );
}
