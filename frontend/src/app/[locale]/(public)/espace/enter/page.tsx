'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import EspacePassClaimQr from '@/components/Organisms/Espace/EspacePassClaimQr';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';
import { Routes } from '@/lib/routes';
import {
    applyStudentPass,
    fetchStudentEnter,
    type StudentPass,
} from '@/lib/student-api';
import { formatDateNumeric } from '@/lib/date-utils';

/** Demi-journée (JOUR): 08:00–15:00 — needs an explicit hours warning before applying. */
function isDemiJourPass(pass: StudentPass): boolean {
    if (pass.hours === '08:00–15:00') return true;
    const n = pass.name
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase();
    return n.includes('demi') && !n.includes('nuit') && !/\b\d+\s*j\b/.test(n);
}

function PassDurationLabel({ pass }: Readonly<{ pass: StudentPass }>) {
    const t = useTranslations('espace.passes');
    if (pass.hours) {
        return (
            <Label variant={EVariantLabel.caption} color="text-gray-500">
                {pass.hours}
            </Label>
        );
    }
    if (!pass.duration || !pass.unit) {
        return (
            <Label variant={EVariantLabel.caption} color="text-gray-500">
                {t('dayPass')}
            </Label>
        );
    }
    return (
        <Label variant={EVariantLabel.caption} color="text-gray-500">
            {t('duration', { count: pass.duration, unit: t(`unit${pass.unit}`) })}
        </Label>
    );
}

export default function EspaceEnterPage() {
    const t = useTranslations('espace.enter');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const { status: sessionStatus } = useSession();
    const [applyingId, setApplyingId] = useState<string | null>(null);
    const [pendingJourPass, setPendingJourPass] = useState<StudentPass | null>(null);

    useEffect(() => {
        if (sessionStatus === 'unauthenticated') {
            const callback = encodeURIComponent(Routes.Espace.enter);
            window.location.assign(`${Routes.Espace.login}?callbackUrl=${callback}`);
        }
    }, [sessionStatus]);

    const enterQuery = useQuery({
        queryKey: ['student-enter'],
        queryFn: fetchStudentEnter,
        enabled: sessionStatus === 'authenticated',
    });

    const applyMutation = useMutation({
        mutationFn: (productId: string) => applyStudentPass(productId),
        onSuccess: async () => {
            openToast(tCommon('success'), t('applySuccess'), { type: EToastType.SUCCESS });
            await queryClient.invalidateQueries({ queryKey: ['student-enter'] });
            await queryClient.invalidateQueries({ queryKey: ['student-me'] });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('applyFailed'), { type: EToastType.ERROR });
        },
        onSettled: () => {
            setApplyingId(null);
            setPendingJourPass(null);
        },
    });

    const requestPass = (pass: StudentPass) => {
        if (isDemiJourPass(pass)) {
            setPendingJourPass(pass);
            return;
        }
        setApplyingId(pass.id);
        applyMutation.mutate(pass.id);
    };

    if (sessionStatus === 'loading' || sessionStatus === 'unauthenticated') {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-gray-25">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </div>
        );
    }

    if (enterQuery.isLoading) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-gray-25">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </div>
        );
    }

    if (enterQuery.error || !enterQuery.data) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-gray-25 px-4 text-center">
                <Label variant={EVariantLabel.body} color="text-gray-700">
                    {t('loadError')}
                </Label>
                <Button
                    id="espace-enter-retry"
                    type={EButtonType.primary}
                    text={t('retry')}
                    isLoading={enterQuery.isFetching}
                    onClick={() => void enterQuery.refetch()}
                />
            </div>
        );
    }

    const { profile, subscription, todayApplication, canApply, passes } = enterQuery.data;

    return (
        <div className="min-h-dvh bg-gray-25">
            <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-10 pt-4 tablet:px-6">
                <div className="flex items-center justify-between gap-3">
                    <BrandLogo
                        alt={tCommon('brandLogoAlt')}
                        width={150}
                        height={36}
                        className="h-8 w-auto object-contain"
                        priority
                    />
                    <div className="flex items-center gap-2">
                        <LanguageSwitcher menuPlacement="top" className="w-auto" />
                        <ThemeToggle />
                    </div>
                </div>

                <Label variant={EVariantLabel.h4} color="text-gray-900" className="mt-8 block">
                    {t('greeting', { name: profile.firstName })}
                </Label>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                    {t('subtitle')}
                </Label>

                {subscription ? (
                    <Div className="mt-6 rounded-2xl bg-primary-500 px-5 py-6 text-white">
                        <Label variant={EVariantLabel.caption} color="text-primary-100" className="block">
                            {t('activeTitle')}
                        </Label>
                        <Label variant={EVariantLabel.h5} color="text-white" className="mt-2 block">
                            {subscription.productName}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-primary-100" className="mt-3 block">
                            {t('activeUntil', {
                                date: formatDateNumeric(subscription.endDate),
                            })}
                        </Label>
                        <Link
                            href={Routes.Espace.index}
                            className="mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 font-semibold text-primary-600"
                        >
                            {t('openHome')}
                        </Link>
                    </Div>
                ) : null}

                {!subscription && todayApplication?.claimQrPayload && !todayApplication.claimTokenUsed ? (
                    <EspacePassClaimQr
                        productName={todayApplication.productName}
                        total={todayApplication.total}
                        qrPayload={todayApplication.claimQrPayload}
                        expiresAt={todayApplication.claimExpiresAt ?? null}
                    />
                ) : null}

                {!subscription && todayApplication && (todayApplication.claimTokenUsed || !todayApplication.claimQrPayload) ? (
                    <Div className="mt-6 rounded-2xl border border-gray-200 bg-white px-5 py-6">
                        <Label variant={EVariantLabel.h5} color="text-gray-900" className="block">
                            {todayApplication.claimTokenUsed ? t('scannedTitle') : t('pendingTitle')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                            {todayApplication.claimTokenUsed ? t('scannedBody') : t('pendingBody')}
                        </Label>
                        <Div className="mt-4 border-t border-gray-100 pt-4">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block">
                                {todayApplication.productName}
                            </Label>
                            <Label
                                variant={EVariantLabel.h5}
                                color="text-primary-500"
                                className="mt-1 block tabular-nums"
                            >
                                {formatMoney(todayApplication.total)}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-400" className="mt-2 block">
                                {t('dayLimitHint')}
                            </Label>
                        </Div>
                        <Link
                            href={Routes.Espace.index}
                            className="mt-5 inline-flex font-semibold text-primary-600 underline-offset-2 hover:underline"
                        >
                            {t('openHome')}
                        </Link>
                    </Div>
                ) : null}

                {canApply ? (
                    <section className="mt-6" aria-label={t('catalogTitle')}>
                        <Label variant={EVariantLabel.h5} color="text-gray-900" className="block">
                            {t('catalogTitle')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                            {t('catalogSubtitle')}
                        </Label>

                        {!passes.length ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-4 block">
                                {t('catalogEmpty')}
                            </Label>
                        ) : (
                            <ul className="mt-4 grid gap-3 tablet:grid-cols-2">
                                {passes.map((pass) => (
                                    <li
                                        key={pass.id}
                                        className="flex flex-col rounded-2xl border border-gray-200 bg-white px-4 py-4"
                                    >
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-900"
                                            className="block"
                                        >
                                            {pass.name}
                                        </Label>
                                        <Div className="mt-2 flex items-baseline justify-between gap-2">
                                            <Label
                                                variant={EVariantLabel.h5}
                                                color="text-primary-500"
                                                className="tabular-nums"
                                            >
                                                {formatMoney(pass.price)}
                                            </Label>
                                            <PassDurationLabel pass={pass} />
                                        </Div>
                                        <Button
                                            id={`espace-enter-apply-${pass.id}`}
                                            type={EButtonType.primary}
                                            text={t('apply')}
                                            className="mt-4 w-full justify-center"
                                            isLoading={applyingId === pass.id && applyMutation.isPending}
                                            disabled={applyMutation.isPending}
                                            onClick={() => requestPass(pass)}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                        <Label variant={EVariantLabel.caption} color="text-gray-400" className="mt-4 block">
                            {t('dayLimitHint')}
                        </Label>
                    </section>
                ) : null}
            </div>

            {pendingJourPass ? (
                <ConfirmationModal
                    overlay
                    icon={IconComponentsEnum.alert}
                    iconBgColor="bg-warning-100"
                    iconColor="text-warning-700"
                    title={t('confirmJourTitle')}
                    description={t('confirmJourBody')}
                    cancelBtnText={tCommon('cancel')}
                    submitBtnText={t('confirmJourSubmit')}
                    isLoading={applyMutation.isPending}
                    onCancel={() => {
                        if (applyMutation.isPending) return;
                        setPendingJourPass(null);
                    }}
                    onSubmit={() => {
                        if (applyMutation.isPending || !pendingJourPass) return;
                        setApplyingId(pendingJourPass.id);
                        applyMutation.mutate(pendingJourPass.id);
                    }}
                />
            ) : null}
        </div>
    );
}
