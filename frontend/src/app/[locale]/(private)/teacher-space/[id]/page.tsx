'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import ProfessorPasswordModal from '@/components/Modals/ProfessorPasswordModal/ProfessorPasswordModal';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import {
    EBadgeSize,
    EBadgeType,
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useRouter } from '@/i18n/navigation';
import { formatMoney } from '@/lib/daily-income-api';
import { formatDateNumeric, formatDateTimeNumeric } from '@/lib/date-utils';
import {
    fetchTeacherPortalAccount,
    inviteProfessorToPortal,
    setProfessorPortalPassword,
    type ProfessorPortalAccess,
    type TeacherPortalBooking,
} from '@/lib/professor-api';
import { Routes } from '@/lib/routes';

const ACCESS_BADGE: Record<ProfessorPortalAccess, EBadgeType> = {
    ACTIVE: EBadgeType.success,
    INVITED: EBadgeType.warning,
    NONE: EBadgeType.primary,
};

function timeOf(iso: string): string {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function BookingRow({ booking }: Readonly<{ booking: TeacherPortalBooking }>) {
    const t = useTranslations('teacherSpace.detail');
    const cancelled = booking.status === 'CANCELLED';
    return (
        <Div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
            <Div className="min-w-0">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                    {formatDateNumeric(booking.startAt)} · {timeOf(booking.startAt)} – {timeOf(booking.endAt)}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block break-words">
                    {[booking.roomName, booking.title].filter(Boolean).join(' · ')}
                </Label>
            </Div>
            <Div className="flex items-center gap-3">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="tabular-nums">
                    {formatMoney(booking.price)}
                </Label>
                <Badge
                    id={`booking-${booking.id}`}
                    text={cancelled ? t('cancelled') : booking.isPaid ? t('paid') : t('unpaid')}
                    type={cancelled ? EBadgeType.error : booking.isPaid ? EBadgeType.success : EBadgeType.warning}
                    size={EBadgeSize.small}
                />
            </Div>
        </Div>
    );
}

export default function TeacherAccountPage() {
    const t = useTranslations('teacherSpace');
    const tProfessors = useTranslations('admin.professors');
    const tCommon = useTranslations('common');
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const { openModal, closeModal, modalPortal } = useModal();

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Calendar);
    }, [isAdmin, router]);

    const accountQuery = useQuery({
        queryKey: ['teacher-space-account', id],
        queryFn: () => fetchTeacherPortalAccount(id),
        enabled: isAdmin,
    });
    const teacher = accountQuery.data;

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['teacher-space-account', id] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-space-summary'] });
        void queryClient.invalidateQueries({ queryKey: ['teacher-space-accounts'] });
    };

    const inviteMutation = useMutation({
        mutationFn: () => inviteProfessorToPortal(id),
        onSuccess: ({ email }) => {
            openToast(tCommon('success'), tProfessors('portalInviteSent', { email }), { type: EToastType.SUCCESS });
            refresh();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message || tProfessors('portalInviteError'), { type: EToastType.ERROR }),
    });

    const passwordMutation = useMutation({
        mutationFn: (password: string) => setProfessorPortalPassword(id, password),
        onSuccess: () => {
            closeModal();
            openToast(tCommon('success'), tProfessors('portalPasswordUpdated'), { type: EToastType.SUCCESS });
            refresh();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message || tProfessors('portalPasswordError'), { type: EToastType.ERROR }),
    });

    if (!isAdmin) return null;

    const actions =
        teacher && teacher.portalAccess !== 'ACTIVE' && teacher.email ? (
            <Button
                id="teacher-invite"
                type={EButtonType.primary}
                size={EButtonSize.medium}
                text={teacher.portalAccess === 'INVITED' ? tProfessors('portalResend') : t('invite')}
                isLoading={inviteMutation.isPending}
                loadingText={tCommon('sending')}
                onClick={() => inviteMutation.mutate()}
            />
        ) : null;

    return (
        <>
            {modalPortal(
                teacher ? (
                    <ProfessorPasswordModal
                        professorName={`${teacher.firstName} ${teacher.lastName}`}
                        email={teacher.email}
                        isLoading={passwordMutation.isPending}
                        onSubmit={(password) => passwordMutation.mutate(password)}
                    />
                ) : null,
            )}
            <LayoutWrapper
                title={teacher ? `${teacher.firstName} ${teacher.lastName}` : t('title')}
                subTitle={teacher?.email ?? undefined}
                leftActions={
                    <Button
                        id="teacher-space-back"
                        type={EButtonType.tertiary}
                        size={EButtonSize.medium}
                        text={tCommon('back')}
                        onClick={() => router.push(Routes.TeacherSpace.index)}
                    />
                }
                rightActions={
                    teacher ? (
                        <Div className="flex flex-wrap items-center gap-2">
                            {teacher.portalAccess !== 'NONE' ? (
                                <Button
                                    id="teacher-password"
                                    type={EButtonType.secondary}
                                    size={EButtonSize.medium}
                                    text={tProfessors('portalChangePassword')}
                                    onClick={openModal}
                                />
                            ) : null}
                            {actions}
                        </Div>
                    ) : undefined
                }
                mainSection={
                    accountQuery.isLoading ? (
                        <Div className="flex justify-center py-16">
                            <Spinner size={ESize.lg} color="text-primary-500" />
                        </Div>
                    ) : !teacher ? (
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                            {t('detail.loadError')}
                        </Label>
                    ) : (
                        <Div className="flex flex-col gap-6">
                            <Div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                <Badge
                                    id="teacher-access"
                                    text={t(`access.${teacher.portalAccess}`)}
                                    type={ACCESS_BADGE[teacher.portalAccess]}
                                    size={EBadgeSize.small}
                                />
                                {teacher.accountCreatedAt ? (
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('detail.accountSince', { date: formatDateTimeNumeric(teacher.accountCreatedAt) })}
                                    </Label>
                                ) : null}
                                <Label variant={EVariantLabel.caption} color="text-gray-500">
                                    {[teacher.specialty, teacher.phone].filter(Boolean).join(' · ')}
                                </Label>
                                {!teacher.email ? (
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('noEmail')}
                                    </Label>
                                ) : null}
                            </Div>

                            <Div className="grid gap-3 sm:grid-cols-3">
                                <StatCard
                                    icon={IconComponentsEnum.calendar}
                                    iconBg="bg-primary-50"
                                    iconColor="text-primary-600"
                                    label={t('detail.stats.upcoming')}
                                    value={String(teacher.bookings.upcoming)}
                                />
                                <StatCard
                                    icon={IconComponentsEnum.clock}
                                    iconBg="bg-success-50"
                                    iconColor="text-success-700"
                                    label={t('detail.stats.thisMonth')}
                                    value={String(teacher.bookings.thisMonth)}
                                />
                                <StatCard
                                    icon={IconComponentsEnum.bookOpenText}
                                    iconBg="bg-accent-50"
                                    iconColor="text-accent-600"
                                    label={t('detail.stats.total')}
                                    value={String(teacher.bookings.total)}
                                />
                            </Div>

                            <Div className="flex flex-col gap-2">
                                <Label variant={EVariantLabel.body} color="text-gray-900" className="block font-semibold">
                                    {t('detail.bookingsTitle')}
                                </Label>
                                {teacher.recentBookings.length === 0 ? (
                                    <Div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                            {t('detail.empty')}
                                        </Label>
                                    </Div>
                                ) : (
                                    <Div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white">
                                        {teacher.recentBookings.map((booking) => (
                                            <BookingRow key={booking.id} booking={booking} />
                                        ))}
                                    </Div>
                                )}
                            </Div>
                        </Div>
                    )
                }
            />
        </>
    );
}
