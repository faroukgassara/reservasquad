'use client';

import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import PosOpenSessionModal from '@/components/Modals/PosOpenSessionModal/PosOpenSessionModal';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { formatMoney } from '@/lib/daily-income-api';
import { Routes } from '@/lib/routes';
import {
    fetchCurrentPosSession,
    fetchLastClosedPosSession,
    fetchPosSettings,
    formatPosDateTime,
    openPosSession,
    personName,
    toAmount,
} from '@/lib/pos-api';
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

export default function PosDashboardPage() {
    const t = useTranslations('pos');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal, closeModal, modalPortal } = useModal();

    const { data: current, isLoading: currentLoading } = useQuery({
        queryKey: ['pos-session-current'],
        queryFn: fetchCurrentPosSession,
    });

    const { data: lastClosed } = useQuery({
        queryKey: ['pos-session-last-closed'],
        queryFn: fetchLastClosedPosSession,
    });

    const { data: posSettings, isLoading: posSettingsLoading } = useQuery({
        queryKey: ['pos-settings'],
        queryFn: fetchPosSettings,
    });

    const openMutation = useMutation({
        mutationFn: (openingCash: number) =>
            openPosSession(posSettings?.allowCashierOverride ? { openingCash } : {}),
        onSuccess: (session) => {
            // Seed the cache before navigating so /caisse/register does not briefly see
            // a null session and bounce back to the dashboard.
            queryClient.setQueryData(['pos-session-current'], session);
            void queryClient.invalidateQueries({ queryKey: ['pos-sessions'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-session-last-closed'] });
            closeModal();
            router.push(Routes.Pos.register);
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    return (
        <>
            {modalPortal(
                <PosOpenSessionModal
                    defaultOpeningCash={posSettings?.defaultOpeningCash ?? 0}
                    locked={!posSettings?.allowCashierOverride}
                    onSubmit={async (openingCash) => {
                        await openMutation.mutateAsync(openingCash);
                    }}
                    isLoading={openMutation.isPending}
                />,
            )}
            <LayoutWrapper
                title={t('dashboard.title')}
                subTitle={t('dashboard.subtitle')}
                mainSection={
                    <Div className="space-y-6">
                        <Div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
                            <Div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                <Div className="flex min-w-0 items-start gap-4">
                                    <Div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-50">
                                        <Icon
                                            name={IconComponentsEnum.shoppingCart}
                                            size={ESize.md}
                                            color="text-primary-600"
                                        />
                                    </Div>
                                    <Div className="flex min-w-0 flex-col gap-1.5">
                                        <Div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                                            <Label variant={EVariantLabel.h4} color="text-gray-900">
                                                {t('dashboard.shop')}
                                            </Label>
                                            {!currentLoading && (
                                                <Badge
                                                    id="pos-shop-status"
                                                    text={current ? t('session.statusOpen') : t('session.statusClosed')}
                                                    type={current ? EBadgeType.success : EBadgeType.warning}
                                                    size={EBadgeSize.medium}
                                                />
                                            )}
                                        </Div>
                                        <Div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1.5 text-gray-500">
                                            {current ? (
                                                <Div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                                        {t('dashboard.openedBy')} :
                                                    </Label>
                                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                                                        {`${personName(current.openedBy)} · ${formatPosDateTime(current.openedAt)}`}
                                                    </Label>
                                                </Div>
                                            ) : null}
                                            {lastClosed?.closedAt ? (
                                                <Div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                                        {t('dashboard.lastClosingDate')} :
                                                    </Label>
                                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-700">
                                                        {formatPosDateTime(lastClosed.closedAt)}
                                                    </Label>
                                                </Div>
                                            ) : null}
                                            {lastClosed ? (
                                                <Div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                                        {t('dashboard.lastClosingBalance')} :
                                                    </Label>
                                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                                                        {formatMoney(toAmount(lastClosed.countedCash))}
                                                    </Label>
                                                </Div>
                                            ) : null}
                                        </Div>
                                    </Div>
                                </Div>

                                <Div className="shrink-0">
                                    <Button
                                        id="pos-shop-action"
                                        type={EButtonType.primary}
                                        size={EButtonSize.large}
                                        text={current ? t('dashboard.continueSelling') : t('session.open')}
                                        isLoading={currentLoading || posSettingsLoading}
                                        onClick={() => (current ? router.push(Routes.Pos.register) : openModal())}
                                        className="w-full sm:w-auto font-bold shadow-md shadow-accent-500/25 px-6"
                                    />
                                </Div>
                            </Div>
                        </Div>
                    </Div>
                }
            />
        </>
    );
}
