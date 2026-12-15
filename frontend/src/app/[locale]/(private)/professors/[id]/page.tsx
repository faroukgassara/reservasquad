'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Button from '@/components/Primitives/Button/Button';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import UnpaidStatCard from '@/components/Primitives/UnpaidStatCard/UnpaidStatCard';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useToast } from '@/contexts/ToastContext';
import { useModal } from '@/contexts/ModalContext';
import ProfessorPasswordModal from '@/components/Modals/ProfessorPasswordModal/ProfessorPasswordModal';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import ReservationFormModal, { type ReservationFormValues } from '@/components/Modals/ReservationFormModal/ReservationFormModal';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { fetchRooms } from '@/lib/room-api';
import { mapReservationConflictMessage } from '@/lib/reservation-conflicts';
import { formatDateNumeric } from '@/lib/date-utils';
import { Routes } from '@/lib/routes';
import { fetchProfessorById, fetchProfessors, inviteProfessorToPortal, setProfessorPortalPassword } from '@/lib/professor-api';
import {
    bulkMarkReservationsPaid,
    fetchReservations,
    formatMoney,
    resolveReservationFormPrice,
    updateReservation,
    type ReservationRecord,
} from '@/lib/reservation-api';
import {
    EBadgeSize,
    EBadgeType,
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Spinner from '@/components/Primitives/Spinner/Spinner';

function formatDate(value: string): string {
    return formatDateNumeric(value);
}

function formatTime(value: string): string {
    return new Date(value).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

type PaidFilter = 'all' | 'paid' | 'unpaid';

export default function ProfessorDetailPage() {
    const t = useTranslations('admin.professors');
    const tRes = useTranslations('admin.reservations');
    const tCommon = useTranslations('common');
    const tStatus = useTranslations('status');
    const params = useParams<{ id: string }>();
    const professorId = params.id;
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const canManage = isAllowed({ anyRoles: ['ADMIN', 'USER'] });
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal, closeModal, modalPortal } = useModal();
    const [page, setPage] = useState(1);
    const [paidFilter, setPaidFilter] = useState<PaidFilter>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | 'CONFIRMED' | 'CANCELLED'>('all');
    const [selected, setSelected] = useState<{ type: 'edit' | 'paid'; reservation: ReservationRecord } | null>(null);
    const {
        openModal: openBookingModal,
        closeModal: closeBookingModal,
        modalPortal: bookingPortal,
    } = useModal({ closeCallBack: () => setSelected(null) });

    useEffect(() => {
        if (!canManage) router.replace(Routes.Calendar);
    }, [canManage, router]);

    const { data: professor, isLoading: professorLoading, isError: professorError, refetch: refetchProfessor } = useQuery({
        queryKey: ['professor', professorId],
        queryFn: () => fetchProfessorById(professorId),
        enabled: canManage && !!professorId,
    });

    const { data: reservationsData, isLoading: reservationsLoading, isPlaceholderData: reservationsRefreshing, isError: reservationsError, refetch: refetchReservations } = useQuery({
        placeholderData: keepPreviousData,
        queryKey: ['professor-reservations', professorId, page, paidFilter, statusFilter],
        queryFn: () =>
            fetchReservations({
                page,
                perPage: 10,
                professorId,
                sortBy: 'startAt',
                sortOrder: 'desc',
                ...(paidFilter === 'paid' ? { isPaid: true } : {}),
                ...(paidFilter === 'unpaid' ? { isPaid: false } : {}),
                ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
            }),
        enabled: canManage && !!professorId,
    });

    const inviteMutation = useMutation({
        mutationFn: () => inviteProfessorToPortal(professorId),
        onSuccess: ({ email }) => {
            void queryClient.invalidateQueries({ queryKey: ['professor', professorId] });
            openToast(tCommon('success'), t('portalInviteSent', { email }), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('portalInviteError'), { type: EToastType.ERROR });
        },
    });

    const passwordMutation = useMutation({
        mutationFn: (newPassword: string) => setProfessorPortalPassword(professorId, newPassword),
        onSuccess: () => {
            closeModal();
            void queryClient.invalidateQueries({ queryKey: ['professor', professorId] });
            openToast(tCommon('success'), t('portalPasswordUpdated'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('portalPasswordError'), { type: EToastType.ERROR });
        },
    });

    const { data: roomsData, isLoading: roomsLoading } = useQuery({
        queryKey: ['rooms-options'],
        queryFn: () => fetchRooms({ page: 1, perPage: 100 }),
        enabled: canManage,
    });
    const { data: professorsData, isLoading: professorsLoading } = useQuery({
        queryKey: ['professors-options'],
        queryFn: () => fetchProfessors({ page: 1, perPage: 100 }),
        enabled: canManage,
    });

    const afterBookingChange = (message: string) => {
        for (const queryKey of ['professor', 'professor-reservations', 'reservations', 'calendar', 'unpaid-summary', 'dashboard-stats']) {
            void queryClient.invalidateQueries({ queryKey: [queryKey] });
        }
        openToast(tCommon('success'), message, { type: EToastType.SUCCESS });
        closeBookingModal();
    };

    const updateMutation = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateReservation>[1] }) =>
            updateReservation(id, body),
        onSuccess: () => afterBookingChange(tRes('updated')),
        onError: (error: Error) =>
            openToast(tCommon('error'), mapReservationConflictMessage(error.message, tRes), { type: EToastType.ERROR }),
    });

    const paidMutation = useMutation({
        mutationFn: (id: string) => bulkMarkReservationsPaid([id]),
        onSuccess: (result) => afterBookingChange(tRes('bulkPaidSuccess', { count: result.updated })),
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const openBooking = (type: 'edit' | 'paid', reservation: ReservationRecord) => {
        setSelected({ type, reservation });
        openBookingModal();
    };

    const handleBookingSubmit = async (values: ReservationFormValues) => {
        const price = resolveReservationFormPrice(values, roomsData?.data ?? [], professorsData?.data ?? []);
        if (!selected || price === null) throw new Error(tRes('priceInvalid'));
        await updateMutation.mutateAsync({
            id: selected.reservation.id,
            body: {
                title: values.title.trim() || undefined,
                roomId: values.roomId,
                professorId: values.professorId || null,
                startAt: new Date(values.startAt).toISOString(),
                endAt: new Date(values.endAt).toISOString(),
                notes: values.notes.trim() || undefined,
                status: values.status,
                isPaid: values.isPaid,
                price,
            },
        });
    };

    const rows = reservationsData?.data ?? [];
    const totalRows = reservationsData?.meta?.total ?? 0;

    const paidOptions = useMemo(
        () => [
            { value: 'all', label: t('filterAllPayments') },
            { value: 'paid', label: tRes('paid') },
            { value: 'unpaid', label: tRes('unpaid') },
        ],
        [t, tRes],
    );

    const statusOptions = useMemo(
        () => [
            { value: 'all', label: t('filterAllStatuses') },
            { value: 'CONFIRMED', label: tStatus('confirmed') },
            { value: 'CANCELLED', label: tStatus('cancelled') },
        ],
        [t, tStatus],
    );

    const columns = useMemo(
        (): ITableColumn<ReservationRecord>[] => [
            {
                headerElement: {
                    value: 'title',
                    label: tRes('titleField'),
                    mobile: 'secondary',
                    render: (_: unknown, row: ReservationRecord) => (
                        <OrganismTable.Cell
                            mainText={row.title || row.room?.name || '—'}
                            supportingText={row.room?.name}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'startAt',
                    label: tRes('startAt'),
                    mobile: 'primary',
                    render: (_: unknown, row: ReservationRecord) => (
                        <OrganismTable.Cell
                            mainText={formatDate(row.startAt)}
                            supportingText={`${formatTime(row.startAt)} – ${formatTime(row.endAt)}`}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'price',
                    label: tRes('price'),
                    mobile: 'secondary',
                    render: (_: unknown, row: ReservationRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.price)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'isPaid',
                    label: tRes('payment'),
                    mobile: 'secondary',
                    render: (_: unknown, row: ReservationRecord) => (
                        <Div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            <Badge
                                id={`prof-res-paid-${row.id}`}
                                text={row.isPaid ? tRes('paid') : tRes('unpaid')}
                                type={row.isPaid ? EBadgeType.success : EBadgeType.warning}
                                size={EBadgeSize.small}
                            />
                            {!row.isPaid && row.status === 'CONFIRMED' ? (
                                <Button
                                    id={`prof-res-mark-paid-${row.id}`}
                                    type={EButtonType.secondary}
                                    size={EButtonSize.small}
                                    text={tRes('bulkPaid')}
                                    onClick={() => openBooking('paid', row)}
                                />
                            ) : null}
                        </Div>
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: tRes('status'),
                    mobile: 'primary',
                    render: (_: unknown, row: ReservationRecord) => (
                        <Badge
                            id={`prof-res-status-${row.id}`}
                            text={
                                row.status === 'CONFIRMED'
                                    ? tStatus('confirmed')
                                    : tStatus('cancelled')
                            }
                            type={
                                row.status === 'CONFIRMED'
                                    ? EBadgeType.success
                                    : EBadgeType.error
                            }
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        // eslint-disable-next-line react-hooks/exhaustive-deps -- openBooking only sets state and opens the dialog
        [tRes, tStatus],
    );

    if (!canManage) return null;

    let subtitle = t('subtitle');
    if (professor) {
        subtitle = `${professor.firstName} ${professor.lastName}`;
        if (professor.specialty) {
            subtitle = `${subtitle} · ${professor.specialty}`;
        }
        if (professor.specialPrice != null) {
            subtitle = `${subtitle} · ${t('specialPriceShort', {
                price: formatMoney(professor.specialPrice),
            })}`;
        }
    }

    const backButton = (
        <Button
            id="professor-back"
            type={EButtonType.tertiary}
            size={EButtonSize.medium}
            iconPosition="only"
            icon={{
                name: IconComponentsEnum.arrowLeft,
                size: ESize.md,
                color: 'text-primary-600',
            }}
            onClick={() => router.push(Routes.Professors.index)}
            aria-label={tCommon('back')}
            className="mt-0.5 shrink-0 border-none bg-gray-100 hover:bg-gray-100 hover:opacity-70 rtl:-scale-x-100"
        />
    );

    let portalAction: ReactNode = null;
    if (isAdmin && professor) {
        const inviteOrStatus =
            professor.portalAccess === 'ACTIVE' ? (
                <Badge
                    id="professor-portal-active"
                    text={t('portalActive')}
                    type={EBadgeType.success}
                    size={EBadgeSize.medium}
                />
            ) : (
                <span title={professor.email ? undefined : t('portalNoEmail')} className="inline-flex">
                    <Button
                        id="professor-portal-invite"
                        type={EButtonType.secondary}
                        size={EButtonSize.medium}
                        iconPosition="left"
                        icon={{ name: IconComponentsEnum.userCheck, size: ESize.sm, color: 'text-primary-600' }}
                        text={professor.portalAccess === 'INVITED' ? t('portalResend') : t('portalInvite')}
                        disabled={!professor.email}
                        isLoading={inviteMutation.isPending}
                        loadingText={tCommon('sending')}
                        onClick={() => inviteMutation.mutate()}
                        className="w-full"
                    />
                </span>
            );
        portalAction = (
            <>
                {inviteOrStatus}
                {professor.portalAccess === 'NONE' ? null : (
                    <Button
                        id="professor-portal-password"
                        type={EButtonType.secondary}
                        size={EButtonSize.medium}
                        iconPosition="left"
                        icon={{ name: IconComponentsEnum.lock, size: ESize.sm, color: 'text-primary-600' }}
                        text={t('portalChangePassword')}
                        onClick={openModal}
                    />
                )}
            </>
        );
    }

    return (
        <>
        {bookingPortal(
            selected?.type === 'paid' ? (
                <ConfirmationModal
                    title={tRes('bulkPaid')}
                    description={tRes('bulkPaidConfirm', { count: 1 })}
                    itemName={[
                        selected.reservation.title || selected.reservation.room?.name,
                        formatDateNumeric(selected.reservation.startAt),
                        formatMoney(selected.reservation.price),
                    ].filter(Boolean).join(' · ')}
                    submitBtnText={tRes('bulkPaid')}
                    cancelBtnText={tCommon('cancel')}
                    isLoading={paidMutation.isPending}
                    onSubmit={() => paidMutation.mutate(selected.reservation.id)}
                />
            ) : selected?.type === 'edit' ? (
                <ReservationFormModal
                    key={selected.reservation.id}
                    mode="edit"
                    reservation={selected.reservation}
                    rooms={roomsData?.data ?? []}
                    professors={professorsData?.data ?? []}
                    roomsLoading={roomsLoading}
                    professorsLoading={professorsLoading}
                    onSubmit={handleBookingSubmit}
                    isLoading={updateMutation.isPending}
                />
            ) : null,
        )}
        {modalPortal(
            professor ? (
                <ProfessorPasswordModal
                    professorName={`${professor.firstName} ${professor.lastName}`}
                    email={professor.email}
                    isLoading={passwordMutation.isPending}
                    onSubmit={(newPassword) => passwordMutation.mutate(newPassword)}
                />
            ) : null,
        )}
        <LayoutWrapper
            title={t('detailTitle')}
            subTitle={professorLoading ? <Skeleton className="mt-1 h-4 w-48" /> : subtitle}
            leftActions={backButton}
            rightActions={portalAction}
            mainSection={
                professorLoading ? (
                    <Div className="flex min-h-48 items-center justify-center py-16">
                        <Spinner color="text-primary-500" size="lg" />
                    </Div>
                ) : professorError ? (
                    <ErrorState onRetry={() => void refetchProfessor()} />
                ) : (
                    <Div className="min-h-full space-y-4">
                        <Div className="grid gap-3 sm:grid-cols-2">
                            <UnpaidStatCard
                                label={t('unpaidTotal')}
                                value={formatMoney(professor?.unpaidTotal ?? 0)}
                                supportingText={t('unpaidCount', { count: professor?.unpaidCount ?? 0 })}
                            />
                            <UnpaidStatCard
                                tone="paid"
                                label={t('paidTotal')}
                                value={formatMoney(professor?.paidTotal ?? 0)}
                                supportingText={t('paidCount', { count: professor?.paidCount ?? 0 })}
                            />
                        </Div>

                        <Div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                            <Div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
                                <Dropdown
                                    label={tRes('payment')}
                                    options={paidOptions}
                                    value={paidFilter}
                                    onChange={(value) => {
                                        if (value === 'all' || value === 'paid' || value === 'unpaid') {
                                            setPaidFilter(value);
                                            setPage(1);
                                        }
                                    }}
                                />
                                <Dropdown
                                    label={tRes('status')}
                                    options={statusOptions}
                                    value={statusFilter}
                                    onChange={(value) => {
                                        if (
                                            value === 'all' ||
                                            value === 'CONFIRMED' ||
                                            value === 'CANCELLED'
                                        ) {
                                            setStatusFilter(value);
                                            setPage(1);
                                        }
                                    }}
                                />
                            </Div>
                        </Div>

                        {reservationsError ? <ErrorState onRetry={() => void refetchReservations()} /> : null}
                        <OrganismTable<ReservationRecord>
                            onClickRow={(row) => openBooking('edit', row)}
                            columns={columns}
                            rows={rows}
                            pageSize={10}
                            searchable={false}
                            isLoading={reservationsLoading}
                            isRefreshing={reservationsRefreshing}
                            emptyMessage={tCommon('empty')}
                            page={page}
                            totalRows={totalRows}
                            onPageChange={setPage}
                        />
                    </Div>
                )
            }
        />
        </>
    );
}
