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
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import RoomFormModal, { type RoomFormValues } from '@/components/Modals/RoomFormModal/RoomFormModal';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { formatMoney } from '@/lib/format';
import { Routes } from '@/lib/routes';
import {
    createRoom,
    deleteRoom,
    fetchRooms,
    fetchRoomStats,
    updateRoom,
    type RoomRecord,
} from '@/lib/room-api';
import PosThumbnail from '@/components/Organisms/Pos/PosThumbnail';
import {
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { ITableAction, ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

type ModalState =
    | { type: 'form'; room: RoomRecord | null }
    | { type: 'delete'; room: RoomRecord }
    | null;

export default function RoomsAdminPage() {
    const t = useTranslations('admin.rooms');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const canManage = isAllowed({ anyRoles: ['ADMIN', 'USER'] });
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const [searchValue, setSearchValue] = useState('');
    const [page, setPage] = useState(1);
    const [modalState, setModalState] = useState<ModalState>(null);
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal, closeModal, modalPortal } = useModal({
        closeCallBack: () => setModalState(null),
    });

    useEffect(() => {
        if (!canManage) router.replace(Routes.Calendar);
    }, [canManage, router]);

    const debouncedSearch = useDebouncedValue(searchValue);
    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['rooms', page, debouncedSearch],
        queryFn: () => fetchRooms({ page, perPage: 10, search: debouncedSearch || undefined }),
        placeholderData: keepPreviousData,
        enabled: canManage,
    });
    // Totals come from the server: the list only holds ten rows.
    const { data: stats, isLoading: statsLoading } = useQuery({
        queryKey: ['rooms', 'stats'],
        queryFn: fetchRoomStats,
        enabled: canManage,
    });

    const invalidateRooms = () => {
        queryClient.invalidateQueries({ queryKey: ['rooms'] });
        queryClient.invalidateQueries({ queryKey: ['rooms-options'] });
    };

    const createMutation = useMutation({
        mutationFn: createRoom,
        onSuccess: () => {
            invalidateRooms();
            openToast(tCommon('success'), t('created'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateRoom>[1] }) =>
            updateRoom(id, body),
        onSuccess: () => {
            invalidateRooms();
            openToast(tCommon('success'), t('updated'), { type: EToastType.SUCCESS });
            setModalState(null);
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const deleteMutation = useMutation({
        mutationFn: deleteRoom,
        onSuccess: () => {
            invalidateRooms();
            openToast(tCommon('success'), t('deleted'), { type: EToastType.SUCCESS });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const rows = data?.data ?? [];
    const totalRows = data?.meta?.total ?? 0;

    const handleFormSubmit = useCallback(
        async (values: RoomFormValues) => {
            const payload = {
                name: values.name.trim(),
                capacity: Number(values.capacity),
                pricePerHour: Number(values.pricePerHour),
                imageUrl: values.imageUrl !== undefined ? values.imageUrl.trim() : undefined,
                studentBookable: values.studentBookable,
            };
            if (modalState?.type === 'form' && modalState.room) {
                await updateMutation.mutateAsync({ id: modalState.room.id, body: payload });
                return;
            }
            await createMutation.mutateAsync(payload);
        },
        [createMutation, modalState, updateMutation],
    );

    const columns = useMemo(
        (): ITableColumn<RoomRecord>[] => [
            {
                headerElement: {
                    value: 'name',
                    label: t('name'),
                    mobile: 'primary',
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell
                            leftChildren={<PosThumbnail imageUrl={row.imageUrl} alt={row.name} />}
                            mainText={row.name}
                            supportingText={row.studentBookable ? t('studentBookableBadge') : undefined}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'capacity',
                    label: t('capacity'),
                    mobile: 'secondary',
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell mainText={String(row.capacity)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'pricePerHour',
                    label: t('pricePerHour'),
                    mobile: 'secondary',
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.pricePerHour)} />
                    ),
                },
            },
        ],
        [t],
    );

    const actions = useMemo((): ITableAction<RoomRecord>[] => {
        const items: ITableAction<RoomRecord>[] = [
            {
                label: tCommon('edit'),
                iconName: IconComponentsEnum.edit,
                onClick: (row) => {
                    setModalState({ type: 'form', room: row });
                    openModal();
                },
            },
        ];
        if (isAdmin) {
            items.push({
                label: tCommon('delete'),
                iconName: IconComponentsEnum.trash,
                onClick: (row) => {
                    setModalState({ type: 'delete', room: row });
                    openModal();
                },
            });
        }
        return items;
    }, [isAdmin, openModal, tCommon]);

    const renderModalContent = () => {
        if (modalState?.type === 'delete') {
            return (
                <ConfirmationModal
                    title={tCommon('delete')}
                    description={t('deleteConfirm')}
                    submitBtnText={tCommon('delete')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => deleteMutation.mutate(modalState.room.id)}
                    isLoading={deleteMutation.isPending}
                    danger
                    itemName={modalState.room.name}
                />
            );
        }
        if (modalState?.type === 'form') {
            return (
                <RoomFormModal
                    mode={modalState.room ? 'edit' : 'create'}
                    room={modalState.room}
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
            <LayoutWrapper
                title={t('title')}
                subTitle={t('subtitle')}
                mainSection={
                    <div className="flex min-h-full flex-col gap-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 laptop:grid-cols-3">
                            <StatCard
                                icon={IconComponentsEnum.home}
                                iconBg="bg-primary-50"
                                iconColor="text-primary-600"
                                label={t('totalRooms')}
                                value={stats ? String(stats.count) : '—'}
                                isLoading={statsLoading}
                            />
                            <StatCard
                                icon={IconComponentsEnum.users}
                                iconBg="bg-accent-50"
                                iconColor="text-accent-600"
                                label={t('totalCapacity')}
                                value={stats ? String(stats.totalCapacity) : '—'}
                                isLoading={statsLoading}
                            />
                            <StatCard
                                icon={IconComponentsEnum.star}
                                iconBg="bg-success-50"
                                iconColor="text-success-600"
                                label={t('averageRate')}
                                value={stats && stats.count > 0 ? formatMoney(stats.averagePricePerHour) : '—'}
                                isLoading={statsLoading}
                            />
                        </div>
                        {isError ? <ErrorState onRetry={() => void refetch()} /> : null}
                        <OrganismTable<RoomRecord>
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
                                <Button
                                    id="rooms-add-btn"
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
                                        setModalState({ type: 'form', room: null });
                                        openModal();
                                    }}
                                />
                            }
                        />
                    </div>
                }
            />
        </>
    );
}
