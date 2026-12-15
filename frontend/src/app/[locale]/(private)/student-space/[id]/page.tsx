'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import {
    EBadgeSize,
    EBadgeType,
    EButtonSize,
    EButtonType,
    EInputType,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useRouter } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import {
    fetchStudentSpaceStudent,
    setStudentSpacePoints,
    setStudentSpaceStatus,
    type StudentPointEvent,
} from '@/lib/student-admin-api';

const REASON_KEY = {
    POS_PURCHASE: 'reasons.POS_PURCHASE',
    REDEMPTION: 'reasons.REDEMPTION',
    ADJUSTMENT: 'reasons.ADJUSTMENT',
    REFERRAL: 'reasons.REFERRAL',
    WHEEL_SPIN: 'reasons.WHEEL_SPIN',
    WHEEL_PRIZE: 'reasons.WHEEL_PRIZE',
} as const;

type ReasonMessageKey =
    | 'reasons.REFUND'
    | 'reasons.REWARD_CANCELLED'
    | (typeof REASON_KEY)[keyof typeof REASON_KEY];

function formatWhen(value: string, locale: string): string {
    return new Date(value).toLocaleString(locale === 'ar' ? 'ar-u-nu-latn' : locale, {
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

export default function StudentSpaceDetailPage() {
    const t = useTranslations('admin.studentSpace');
    const tCommon = useTranslations('common');
    const tStatus = useTranslations('status');
    const locale = useLocale();
    const formatPoints = useFormatPoints();
    const params = useParams<{ id: string }>();
    const studentId = params.id;
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const { openModal, closeModal, modalPortal } = useModal();
    const pointsModal = useModal();

    const [balance, setBalance] = useState('');
    const [note, setNote] = useState('');

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Calendar);
    }, [isAdmin, router]);

    const studentQuery = useQuery({
        queryKey: ['student-space-student', studentId],
        queryFn: () => fetchStudentSpaceStudent(studentId),
        enabled: isAdmin && !!studentId,
    });

    const student = studentQuery.data;

    useEffect(() => {
        if (student) setBalance(String(student.points));
    }, [student]);

    const statusMutation = useMutation({
        mutationFn: (status: 'ACTIVE' | 'INACTIVE') => setStudentSpaceStatus(studentId, status),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['student-space-student', studentId] });
            void queryClient.invalidateQueries({ queryKey: ['student-space-students'] });
            void queryClient.invalidateQueries({ queryKey: ['student-space-summary'] });
            openToast(tCommon('success'), t('statusSaved'), { type: EToastType.SUCCESS });
            closeModal();
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const pointsMutation = useMutation({
        mutationFn: () => setStudentSpacePoints(studentId, Number(balance), note.trim()),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['student-space-student', studentId] });
            void queryClient.invalidateQueries({ queryKey: ['student-space-students'] });
            void queryClient.invalidateQueries({ queryKey: ['student-space-summary'] });
            setNote('');
            pointsModal.closeModal();
            openToast(tCommon('success'), t('pointsSaved'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const savePoints = () => {
        const next = Number(balance);
        if (!Number.isFinite(next) || next < 0) {
            openToast(tCommon('error'), t('pointsInvalid'), { type: EToastType.ERROR });
            return;
        }
        if (note.trim().length < 3) {
            openToast(tCommon('error'), t('noteRequired'), { type: EToastType.ERROR });
            return;
        }
        pointsModal.openModal();
    };

    const nextBalance = Number(balance);
    const balanceChanged =
        !!student && balance.trim() !== '' && Number.isFinite(nextBalance) && nextBalance >= 0 && nextBalance !== student.points;
    const delta = student ? nextBalance - student.points : 0;
    // Isolated left-to-right so the arrow and sign read the same in Arabic.
    const pointsPreview = student
        ? `\u2066${formatPoints(student.points)} → ${formatPoints(nextBalance)} (${delta < 0 ? '−' : '+'}${formatPoints(Math.abs(delta))})\u2069`
        : '';

    if (!isAdmin) return null;

    const nextStatus = student?.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

    return (
        <>
            {modalPortal(
                student ? (
                    <ConfirmationModal
                        title={nextStatus === 'INACTIVE' ? t('deactivate') : t('activate')}
                        description={nextStatus === 'INACTIVE' ? t('confirmDeactivate') : t('confirmActivate')}
                        submitBtnText={nextStatus === 'INACTIVE' ? t('deactivate') : t('activate')}
                        cancelBtnText={tCommon('cancel')}
                        onSubmit={() => statusMutation.mutate(nextStatus)}
                        isLoading={statusMutation.isPending}
                        danger={nextStatus === 'INACTIVE'}
                        itemName={`${student.firstName} ${student.lastName}`}
                        icon={IconComponentsEnum.info}
                        iconBgColor={nextStatus === 'INACTIVE' ? 'bg-danger-100' : 'bg-warning-100'}
                        iconColor={nextStatus === 'INACTIVE' ? 'text-danger-600' : 'text-warning-700'}
                    />
                ) : null,
            )}

            {pointsModal.modalPortal(
                student ? (
                    <ConfirmationModal
                        title={t('confirmPointsTitle')}
                        description={pointsPreview}
                        itemName={`${student.firstName} ${student.lastName}`}
                        submitBtnText={tCommon('save')}
                        cancelBtnText={tCommon('cancel')}
                        onSubmit={() => pointsMutation.mutate()}
                        isLoading={pointsMutation.isPending}
                        icon={IconComponentsEnum.star}
                        iconBgColor="bg-warning-100"
                        iconColor="text-warning-700"
                    />
                ) : null,
            )}

            <LayoutWrapper
                title={student ? `${student.firstName} ${student.lastName}` : t('title')}
                subTitle={student?.email}
                leftActions={
                    <Button
                        id="student-space-back"
                        type={EButtonType.tertiary}
                        size={EButtonSize.medium}
                        text={t('back')}
                        onClick={() => router.push(Routes.StudentSpace.index)}
                    />
                }
                rightActions={
                    student ? (
                        <Div className="flex flex-wrap items-center gap-2">
                            {student.clientId ? (
                                <Button
                                    id="student-space-client"
                                    type={EButtonType.secondary}
                                    size={EButtonSize.medium}
                                    text={t('clientFile')}
                                    onClick={() => router.push(Routes.Pos.client(student.clientId!))}
                                />
                            ) : null}
                            <Button
                                id="student-space-status"
                                type={student.status === 'ACTIVE' ? EButtonType.secondary : EButtonType.primary}
                                size={EButtonSize.medium}
                                text={student.status === 'ACTIVE' ? t('deactivate') : t('activate')}
                                onClick={openModal}
                            />
                        </Div>
                    ) : undefined
                }
                mainSection={
                    studentQuery.isLoading ? (
                        <Div className="flex justify-center py-16">
                            <Spinner size={ESize.lg} color="text-primary-500" />
                        </Div>
                    ) : studentQuery.error || !student ? (
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                            {t('loadError')}
                        </Label>
                    ) : (
                        <Div className="flex flex-col gap-6">
                            <Div className="flex items-center gap-2">
                                <Badge
                                    id="student-detail-status"
                                    text={student.status === 'ACTIVE' ? tStatus('active') : tStatus('inactive')}
                                    type={student.status === 'ACTIVE' ? EBadgeType.success : EBadgeType.error}
                                    size={EBadgeSize.small}
                                />
                            </Div>

                            <Div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                <StatCard
                                    icon={IconComponentsEnum.star}
                                    iconBg="bg-warning-50"
                                    iconColor="text-warning-700"
                                    label={t('columns.points')}
                                    value={formatPoints(student.points)}
                                />
                                <StatCard
                                    icon={IconComponentsEnum.arrowRight}
                                    iconBg="bg-success-50"
                                    iconColor="text-success-700"
                                    label={t('columns.monthly')}
                                    value={formatPoints(student.monthlyPoints)}
                                />
                                <StatCard
                                    icon={IconComponentsEnum.calendar}
                                    iconBg="bg-primary-50"
                                    iconColor="text-primary-600"
                                    label={t('presence')}
                                    value={String(student.presenceDays)}
                                />
                                <StatCard
                                    icon={IconComponentsEnum.users}
                                    iconBg="bg-accent-50"
                                    iconColor="text-accent-600"
                                    label={t('referrals')}
                                    value={String(student.referrals)}
                                />
                            </Div>

                            <Div className="rounded-2xl border border-gray-200 bg-white p-4">
                                <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
                                    {t('subscription')}
                                </Label>
                                {student.subscription ? (
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="mt-2 block">
                                        {t('subscriptionLine', {
                                            name: student.subscription.name,
                                            number: student.subscription.number,
                                            date: new Date(student.subscription.endDate).toLocaleDateString(
                                                locale === 'ar' ? 'ar-u-nu-latn' : locale,
                                                { dateStyle: 'medium' },
                                            ),
                                        })}
                                    </Label>
                                ) : (
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-2 block">
                                        {t('noSubscription')}
                                    </Label>
                                )}
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-2 block">
                                    {t('presenceMonth', { count: student.presenceThisMonth })}
                                </Label>
                            </Div>

                            <Div className="rounded-2xl border border-gray-200 bg-white p-4">
                                <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
                                    {t('adjustTitle')}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                                    {t('adjustHint')}
                                </Label>
                                <Div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <Input
                                        id="student-points-balance"
                                        label={t('newBalance')}
                                        type={EInputType.number}
                                        value={balance}
                                        onChange={(e) => setBalance(e.target.value)}
                                    />
                                    <Input
                                        id="student-points-note"
                                        label={t('note')}
                                        placeholder={t('notePlaceholder')}
                                        isTextArea
                                        rows={3}
                                        value={note}
                                        onChange={(e) => setNote(e.target.value)}
                                    />
                                </Div>
                                {balanceChanged ? (
                                    <p aria-live="polite" className="mt-3 text-sm font-semibold tabular-nums text-gray-900">
                                        {pointsPreview}
                                    </p>
                                ) : null}
                                <Div className="mt-3">
                                    <Button
                                        id="student-points-save"
                                        type={EButtonType.primary}
                                        size={EButtonSize.medium}
                                        text={tCommon('save')}
                                        isLoading={pointsMutation.isPending}
                                        loadingText={tCommon('saving')}
                                        disabled={!student.clientId}
                                        onClick={savePoints}
                                    />
                                </Div>
                            </Div>

                            <Div className="rounded-2xl border border-gray-200 bg-white p-4">
                                <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
                                    {t('history')}
                                </Label>
                                {student.history.length === 0 ? (
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-3 block">
                                        {t('historyEmpty')}
                                    </Label>
                                ) : (
                                    <Div className="mt-3 flex flex-col divide-y divide-gray-100">
                                        {student.history.map((row) => {
                                            const reason = eventLabel(row, t);
                                            const name = row.label?.trim();
                                            return (
                                                <HistoryRow
                                                    key={row.id}
                                                    row={row}
                                                    title={name || reason}
                                                    reason={name ? reason : null}
                                                    points={formatPoints(row.delta)}
                                                    balance={t('balanceAfter', { count: formatPoints(row.balanceAfter) })}
                                                    when={formatWhen(row.createdAt, locale)}
                                                />
                                            );
                                        })}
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

function HistoryRow({
    row,
    title,
    reason,
    points,
    balance,
    when,
}: {
    row: StudentPointEvent;
    title: string;
    reason: string | null;
    points: string;
    balance: string;
    when: string;
}) {
    const positive = row.delta >= 0;
    return (
        <Div className="flex items-start justify-between gap-3 py-3">
            <Div className="min-w-0">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block">
                    {title}
                </Label>
                {reason ? (
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                        {reason}
                    </Label>
                ) : null}
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                    {when}
                </Label>
            </Div>
            <Div className="shrink-0 text-end">
                <Label variant={EVariantLabel.bodySmall} color={positive ? 'text-success-700' : 'text-danger-600'} className="block">
                    {positive ? '+' : ''}
                    {points}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                    {balance}
                </Label>
            </Div>
        </Div>
    );
}

function eventLabel(row: StudentPointEvent, t: (key: ReasonMessageKey) => string): string {
    if (row.refType === 'PosRefund') return t('reasons.REFUND');
    if (row.refType === 'SaleOrderCancel' || row.refType === 'SubscriptionCancel') return t('reasons.REWARD_CANCELLED');
    const key = REASON_KEY[row.reason as keyof typeof REASON_KEY];
    return key ? t(key) : row.reason;
}
