'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import EspaceClosedTodayNotice from '@/components/Organisms/Espace/EspaceClosedTodayNotice';
import EspacePassClaimQr from '@/components/Organisms/Espace/EspacePassClaimQr';
import { isDemiJourName, morningPassError, passClosingTime } from '@/components/Organisms/Espace/espacePasses';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Icon from '@/components/Primitives/Icon/Icon';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { signOutStudent } from '@/lib/espace-device';
import { ApiError } from '@/lib/api-error';
import { formatMoney } from '@/lib/money';
import { Routes } from '@/lib/routes';
import {
    applyStudentPass,
    cancelStudentPass,
    fetchStudentEnter,
    type StudentPass,
} from '@/lib/student-api';
import { formatDateNumeric } from '@/lib/date-utils';

/** Demi-journée (JOUR): 08:00–15:00 — needs an explicit hours warning before applying. */
function isDemiJourPass(pass: StudentPass): boolean {
    if (pass.hours === '08:00–15:00') return true;
    return isDemiJourName(pass.name);
}

function usePassDuration() {
    const t = useTranslations('espace.passes');
    return (pass: StudentPass): string => {
        if (pass.hours) return pass.hours;
        if (!pass.duration || !pass.unit) return t('dayPass');
        return t('duration', { count: pass.duration, unit: t(`unit${pass.unit}`) });
    };
}

/** Home link and sign-out: an installed app has no browser Back. */
function EnterHeader() {
    const tCommon = useTranslations('common');
    const tNav = useTranslations('espace.nav');
    const tProfil = useTranslations('espace.profil');
    const [leaving, setLeaving] = useState(false);

    return (
        <header className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
                <Link
                    id="espace-enter-home"
                    href={Routes.Espace.index}
                    aria-label={tNav('home')}
                    title={tNav('home')}
                    className="-ms-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-gray-100"
                >
                    <Icon name={IconComponentsEnum.arrowLeft} size={ESize.md} color="text-gray-700" className="rtl:rotate-180" />
                </Link>
                <BrandLogo
                    alt={tCommon('brandLogoAlt')}
                    width={150}
                    height={36}
                    className="h-7 w-auto min-w-0 object-contain tablet:h-8"
                    priority
                />
            </div>
            <div className="flex shrink-0 items-center gap-1 tablet:gap-2">
                <LanguageSwitcher flag menuPlacement="top" className="sm:hidden" />
                <LanguageSwitcher menuPlacement="top" className="hidden w-auto sm:flex" />
                <ThemeToggle />
                <IconButton
                    id="espace-enter-signout"
                    icon={IconComponentsEnum.logOut}
                    label={tProfil('signOut')}
                    isLoading={leaving}
                    onClick={() => {
                        setLeaving(true);
                        void signOutStudent().catch(() => setLeaving(false));
                    }}
                />
            </div>
        </header>
    );
}

export default function EspaceEnterPage() {
    const t = useTranslations('espace.enter');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const { status: sessionStatus } = useSession();
    const [applyingId, setApplyingId] = useState<string | null>(null);
    const [pendingPass, setPendingPass] = useState<StudentPass | null>(null);
    const [cancelling, setCancelling] = useState<{ id: string; productName: string } | null>(null);
    const passDuration = usePassDuration();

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
        // The till scans the claim QR and takes the payment elsewhere: follow it from here.
        refetchInterval: (query) => {
            const current = query.state.data;
            // Otherwise once a minute: the passes on offer change with the hour.
            if (!current?.todayApplication) return 60_000;
            return current.todayApplication.claimTokenUsed ? 10_000 : 4_000;
        },
    });

    const applyMutation = useMutation({
        mutationFn: (productId: string) => applyStudentPass(productId),
        onSuccess: async () => {
            openToast(tCommon('success'), t('applySuccess'), { type: EToastType.SUCCESS });
            await queryClient.invalidateQueries({ queryKey: ['student-enter'] });
            await queryClient.invalidateQueries({ queryKey: ['student-me'] });
        },
        onError: (error: Error) => {
            const known = morningPassError(error.message);
            openToast(tCommon('error'), known ? t('jourEndedBody') : error.message || t('applyFailed'), { type: EToastType.ERROR });
            void queryClient.invalidateQueries({ queryKey: ['student-enter'] });
        },
        onSettled: () => {
            setApplyingId(null);
            setPendingPass(null);
        },
    });

    const cancelMutation = useMutation({
        mutationFn: cancelStudentPass,
        onSuccess: () => openToast(tCommon('success'), t('cancelSuccess'), { type: EToastType.SUCCESS }),
        onError: (error) => {
            const tooLate = error instanceof ApiError && error.status === 409;
            openToast(tCommon('error'), t(tooLate ? 'cancelTooLate' : 'cancelFailed'), { type: EToastType.ERROR });
        },
        onSettled: async () => {
            // Refused or not, show where the request really stands.
            await queryClient.invalidateQueries({ queryKey: ['student-enter'] });
            setCancelling(null);
        },
    });

    const pendingIsNight = Boolean(pendingPass && pendingPass.id === enterQuery.data?.nightSupplement.pass?.id);
    const pendingIsJour = pendingPass ? isDemiJourPass(pendingPass) : false;

    if (sessionStatus === 'loading' || sessionStatus === 'unauthenticated' || enterQuery.isLoading) {
        return (
            <main className="flex min-h-dvh items-center justify-center bg-gray-25">
                <h1 className="sr-only">{t('catalogTitle')}</h1>
                <Spinner size={ESize.lg} color="text-primary-500" />
            </main>
        );
    }

    // A failed background refresh keeps what is already on screen.
    if (!enterQuery.data) {
        return (
            <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 pt-4">
                <EnterHeader />
                <h1 className="sr-only">{t('catalogTitle')}</h1>
                <ErrorState message={t('loadError')} onRetry={() => void enterQuery.refetch()} />
            </main>
        );
    }

    const { profile, subscription, morningEnded, nextPass, renewal, todayApplication, canApply, passes, nightSupplement, closedToday } = enterQuery.data;
    // A renewal opens on the pass the student already has.
    const samePass = renewal ? passes.find((pass) => pass.id === renewal.productId) : undefined;
    const orderedPasses = samePass ? [samePass, ...passes.filter((pass) => pass !== samePass)] : passes;

    return (
        <div className="min-h-dvh bg-gray-25">
            <main className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-10 pt-4 tablet:px-6">
                <EnterHeader />

                <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="mt-8 block">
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
                        <Label as="h2" variant={EVariantLabel.h5} color="text-white" className="mt-2 block">
                            {subscription.productName}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-primary-100" className="mt-3 block">
                            {subscription.closesAt
                                ? t('activeUntilTime', { time: passClosingTime(subscription.closesAt) })
                                : t('activeUntil', { date: formatDateNumeric(subscription.endDate) })}
                        </Label>
                        {nightSupplement.paid ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-white" className="mt-1 block">
                                {t('nightPaid')}
                            </Label>
                        ) : null}
                        {nextPass ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-white" className="mt-1 block">
                                {t('nextPaid', {
                                    name: nextPass.productName,
                                    date: formatDateNumeric(nextPass.startDate),
                                })}
                            </Label>
                        ) : null}
                        <Link
                            href={Routes.Espace.index}
                            className="mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 font-semibold text-primary-600"
                        >
                            {t('openHome')}
                        </Link>
                    </Div>
                ) : null}

                {morningEnded ? (
                    <Div role="status" className="mt-6 rounded-2xl border border-warning-200 bg-warning-50 px-5 py-4">
                        <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                            {t('jourEndedTitle')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="mt-1 block">
                            {t('jourEndedBody')}
                        </Label>
                    </Div>
                ) : null}

                {nightSupplement.pass ? (
                    <section className="mt-6 rounded-2xl border border-gray-200 bg-white px-5 py-6" aria-label={t('nightTitle')}>
                        <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="block">
                            {t('nightTitle')}
                        </Label>
                        <Div className="mt-4 flex items-baseline justify-between gap-2">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900">
                                {nightSupplement.pass.name}
                            </Label>
                            <Label as="p" variant={EVariantLabel.h5} color="text-primary-500" className="tabular-nums">
                                {formatMoney(nightSupplement.pass.price)}
                            </Label>
                        </Div>
                        <Button
                            id="espace-enter-night"
                            type={EButtonType.primary}
                            text={t('nightApply')}
                            className="mt-4 min-h-11 w-full justify-center"
                            disabled={applyMutation.isPending}
                            onClick={() => setPendingPass(nightSupplement.pass)}
                        />
                    </section>
                ) : null}

                {todayApplication?.claimQrPayload && !todayApplication.claimTokenUsed ? (
                    <EspacePassClaimQr
                        productName={todayApplication.productName}
                        total={todayApplication.total}
                        qrPayload={todayApplication.claimQrPayload}
                        expiresAt={todayApplication.claimExpiresAt ?? null}
                        detail={
                            todayApplication.isNightSupplement
                                ? t('nightUntil')
                                : subscription
                                ? t('startsOn', { date: formatDateNumeric(todayApplication.startDate) })
                                : null
                        }
                        onCancel={() => setCancelling(todayApplication)}
                    />
                ) : null}

                {todayApplication && (todayApplication.claimTokenUsed || !todayApplication.claimQrPayload) ? (
                    <Div className="mt-6 rounded-2xl border border-gray-200 bg-white px-5 py-6">
                        {todayApplication.claimTokenUsed ? (
                            <span className="mb-3 flex size-14 items-center justify-center rounded-full bg-success-50 motion-safe:animate-pop-in">
                                <Icon name={IconComponentsEnum.checkCircle} size={ESize.lg} color="text-success-600" />
                            </span>
                        ) : null}
                        <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="block">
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
                                as="p"
                                variant={EVariantLabel.h5}
                                color="text-primary-500"
                                className="mt-1 block tabular-nums"
                            >
                                {formatMoney(todayApplication.total)}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-400" className="mt-2 block">
                                {todayApplication.isNightSupplement ? t('nightUntil') : t('dayLimitHint')}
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

                {!todayApplication && closedToday && (!subscription || renewal) ? <EspaceClosedTodayNotice note={closedToday.note} /> : null}

                {canApply ? (
                    <section className="mt-6" aria-label={renewal ? t('renewTitle') : t('catalogTitle')}>
                        <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="block">
                            {renewal ? t('renewTitle') : t('catalogTitle')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                            {renewal
                                ? t('renewSubtitle', { date: formatDateNumeric(renewal.startDate) })
                                : t('catalogSubtitle')}
                        </Label>

                        {!passes.length ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-4 block">
                                {t('catalogEmpty')}
                            </Label>
                        ) : (
                            <ul className="mt-4 grid gap-3 tablet:grid-cols-2">
                                {orderedPasses.map((pass) => (
                                    <li
                                        key={pass.id}
                                        className={`flex flex-col rounded-2xl border bg-white px-4 py-4 ${
                                            pass === samePass
                                                ? 'border-primary-500 ring-1 ring-primary-500 tablet:col-span-2'
                                                : 'border-gray-200'
                                        }`}
                                    >
                                        {pass === samePass ? (
                                            <Label variant={EVariantLabel.caption} color="text-primary-600" className="mb-1 block">
                                                {t('renewSame')}
                                            </Label>
                                        ) : null}
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-900"
                                            className="block"
                                        >
                                            {pass.name}
                                        </Label>
                                        <Div className="mt-2 flex items-baseline justify-between gap-2">
                                            <Label
                                                as="p"
                                                variant={EVariantLabel.h5}
                                                color="text-primary-500"
                                                className="tabular-nums"
                                            >
                                                {formatMoney(pass.price)}
                                            </Label>
                                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                                {passDuration(pass)}
                                            </Label>
                                        </Div>
                                        <Button
                                            id={`espace-enter-apply-${pass.id}`}
                                            type={samePass && pass !== samePass ? EButtonType.secondary : EButtonType.primary}
                                            text={pass === samePass ? t('renewApply') : t('apply')}
                                            className="mt-4 w-full justify-center"
                                            isLoading={applyingId === pass.id && applyMutation.isPending}
                                            loadingText={tCommon('processing')}
                                            disabled={applyMutation.isPending}
                                            onClick={() => setPendingPass(pass)}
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
            </main>

            {cancelling ? (
                <ConfirmationModal
                    overlay
                    danger
                    title={t('cancelTitle')}
                    itemName={cancelling.productName}
                    description={t('cancelBody')}
                    cancelBtnText={t('cancelKeep')}
                    submitBtnText={t('cancelRequest')}
                    loadingText={tCommon('processing')}
                    isLoading={cancelMutation.isPending}
                    onCancel={() => setCancelling(null)}
                    onSubmit={() => {
                        if (!cancelMutation.isPending) cancelMutation.mutate(cancelling.id);
                    }}
                />
            ) : null}
            {pendingPass ? (
                <ConfirmationModal
                    overlay
                    icon={IconComponentsEnum.alert}
                    iconBgColor="bg-warning-100"
                    iconColor="text-warning-700"
                    title={pendingIsJour ? t('confirmJourTitle') : pendingIsNight ? t('nightTitle') : t('confirmTitle')}
                    itemName={`${pendingPass.name} · ${formatMoney(pendingPass.price)} · ${passDuration(pendingPass)}`}
                    description={pendingIsJour ? t('confirmJourBody') : pendingIsNight ? t('nightBody') : t('dayLimitHint')}
                    cancelBtnText={tCommon('cancel')}
                    submitBtnText={
                        pendingIsNight
                            ? t('nightApply')
                            : renewal && pendingPass === samePass
                              ? t('renewApply')
                              : t('confirmJourSubmit')
                    }
                    isLoading={applyMutation.isPending}
                    onCancel={() => {
                        if (applyMutation.isPending) return;
                        setPendingPass(null);
                    }}
                    onSubmit={() => {
                        if (applyMutation.isPending) return;
                        setApplyingId(pendingPass.id);
                        applyMutation.mutate(pendingPass.id);
                    }}
                />
            ) : null}
        </div>
    );
}
