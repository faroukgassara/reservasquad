'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useSession } from 'next-auth/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import OrganismPosOrderPanel from '@/components/Organisms/Pos/OrganismPosOrderPanel';
import OrganismPosProductGrid from '@/components/Organisms/Pos/OrganismPosProductGrid';
import OrganismPosRegisterBar from '@/components/Organisms/Pos/OrganismPosRegisterBar';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Icon from '@/components/Primitives/Icon/Icon';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import { PosCartProvider } from '@/contexts/PosCartContext';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EInputType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { formatMoney } from '@/lib/daily-income-api';
import {
    fetchAvailablePosProducts,
    fetchLastClosedPosSession,
    fetchPosCategories,
    fetchPosSettings,
    formatPosDateTime,
    openPosSession,
    toAmount,
    type PosSession,
} from '@/lib/pos-api';
import { Routes } from '@/lib/routes';

const noop = () => {};

/** What the cashier just closed: the figures to write down or hand over. */
function ClosingSummary({ session, onDismiss }: Readonly<{ session: PosSession; onDismiss?: () => void }>) {
    const t = useTranslations('pos');
    const tCommon = useTranslations('common');
    const difference = toAmount(session.difference);
    const counted = toAmount(session.countedCash);
    const rows = [
        [t('close.expectedCashTotal'), formatMoney(toAmount(session.expectedCash))],
        [t('sessions.closingBalance'), formatMoney(counted)],
        [t('session.difference'), formatMoney(difference)],
        ...(session.removedCash == null
            ? []
            : [
                  [t('sessions.removedCash'), formatMoney(toAmount(session.removedCash))],
                  [t('sessions.floatLeft'), formatMoney(counted - toAmount(session.removedCash))],
              ]),
    ];

    return (
        <section className="border-b border-gray-100 bg-success-50 px-6 py-4">
            <Div className="flex items-center justify-between gap-3">
                <Label as="h2" variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold">
                    {t('close.summaryTitle', { number: session.number })}
                </Label>
                {onDismiss ? (
                    <IconButton icon={IconComponentsEnum.close} label={tCommon('close')} onClick={onDismiss} />
                ) : null}
            </Div>
            <dl className="space-y-1 text-sm">
                {rows.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3">
                        <dt className="text-gray-600">{label}</dt>
                        <dd className="font-semibold text-gray-900 tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/** The till when no session is open: a blurred, inert register with the "open session" card on top. */
export default function OrganismPosClosedTill({
    closedSession,
    onDismissSummary,
}: Readonly<{ closedSession?: PosSession | null; onDismissSummary?: () => void }>) {
    const t = useTranslations('pos');
    const tCommon = useTranslations('common');
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { data: auth } = useSession();
    const shortcut =
        auth?.user?.role === 'ADMIN'
            ? { href: Routes.Pos.sessions, label: t('register.goToSessions'), icon: IconComponentsEnum.layers }
            : { href: Routes.Calendar, label: t('register.goToReservations'), icon: IconComponentsEnum.calendar };

    const { data: lastClosed } = useQuery({
        queryKey: ['pos-session-last-closed'],
        queryFn: fetchLastClosedPosSession,
    });
    const {
        data: posSettings,
        isLoading: posSettingsLoading,
        isError: posSettingsFailed,
        refetch: refetchPosSettings,
    } = useQuery({
        queryKey: ['pos-settings'],
        queryFn: fetchPosSettings,
    });
    const { data: products = [], isLoading: productsLoading } = useQuery({
        queryKey: ['pos-products-available'],
        queryFn: fetchAvailablePosProducts,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    });
    const { data: categories = [], isLoading: categoriesLoading } = useQuery({
        queryKey: ['pos-categories'],
        queryFn: fetchPosCategories,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    });

    const openMutation = useMutation({
        mutationFn: (openingCash: number) =>
            openPosSession(posSettings?.allowCashierOverride ? { openingCash } : {}),
        onSuccess: (session) => {
            // Seeding the cache swaps this screen for the live register straight away.
            queryClient.setQueryData(['pos-session-current'], session);
            void queryClient.invalidateQueries({ queryKey: ['pos-sessions'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-session-last-closed'] });
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    // The admin either fixes the opening cash or lets whoever opens the till type it.
    const locked = !posSettings?.allowCashierOverride;
    const defaultCash = posSettings?.defaultOpeningCash ?? 0;
    const [typedCash, setTypedCash] = useState<string | null>(null);
    const [invalidCash, setInvalidCash] = useState(false);
    const cash = typedCash ?? String(defaultCash);

    const openSession = (event: FormEvent) => {
        event.preventDefault();
        if (!posSettings || openMutation.isPending) return;
        const amount = Number(cash.replace(',', '.'));
        if (!locked && (!cash.trim() || !Number.isFinite(amount) || amount < 0)) {
            setInvalidCash(true);
            return;
        }
        openMutation.mutate(locked ? defaultCash : amount);
    };

    return (
        <>
            <OrganismPosRegisterBar
                tillDisabled
                ordersCount={0}
                onOrders={noop}
                onPresence={noop}
                onMemberships={noop}
                onCloseSession={noop}
                onConnectAfficheur={noop}
                afficheurConnected={false}
            />
            <Div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
                <div inert aria-hidden="true" className="flex min-h-0 flex-1 select-none flex-col blur-[2px]">
                    <Div className="flex min-h-0 flex-1">
                        <Div className="hidden min-h-0 flex-col border-gray-200 tablet:flex tablet:w-96 tablet:flex-none tablet:border-e laptop:w-[460px] xl:w-[500px] 2xl:w-[540px]">
                            {/* An empty cart under a placeholder id: the real panel, with nothing to sell yet. */}
                            <PosCartProvider sessionId="closed">
                                <OrganismPosOrderPanel
                                    onPay={noop}
                                    onPickInvoice={noop}
                                    onPickSaleOrder={noop}
                                    onPickSubscription={noop}
                                    onPickCreditPayment={noop}
                                />
                            </PosCartProvider>
                        </Div>
                        <Div className="flex min-h-0 min-w-0 flex-1 flex-col">
                            <OrganismPosProductGrid
                                products={products}
                                categories={categories}
                                isLoading={productsLoading || categoriesLoading}
                                onAdd={noop}
                            />
                        </Div>
                    </Div>
                </div>

                <Div className="absolute inset-0 flex overflow-y-auto bg-gray-900/40 p-4">
                    <Div className="m-auto w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
                        {closedSession ? (
                            <ClosingSummary session={closedSession} onDismiss={onDismissSummary} />
                        ) : null}
                        <form onSubmit={openSession} noValidate className="flex flex-col gap-5 p-6">
                            <Div className="flex items-start gap-4">
                                <Div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-warning-50">
                                    <Icon name={IconComponentsEnum.lock} size={ESize.sm} color="text-warning-600" />
                                </Div>
                                <Div className="flex min-w-0 flex-col gap-1">
                                    <Label as="h1" variant={EVariantLabel.bodyLarge} color="text-gray-900" className="font-semibold">
                                        {t('register.closedTitle')}
                                    </Label>
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                        {locked ? t('session.openSubtitleLocked') : t('session.openSubtitle')}
                                    </Label>
                                </Div>
                            </Div>
                            {posSettingsFailed && !posSettings ? (
                                <ErrorState onRetry={() => void refetchPosSettings()} />
                            ) : null}
                            {posSettings && locked ? (
                                <Div className="flex flex-col gap-1">
                                    <Div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3">
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                                            {t('session.openingCash')}
                                        </Label>
                                        <Label
                                            variant={EVariantLabel.bodyLarge}
                                            color="text-gray-900"
                                            className="font-semibold tabular-nums"
                                        >
                                            {formatMoney(defaultCash)}
                                        </Label>
                                    </Div>
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('session.openingCashLockedHint')}
                                    </Label>
                                </Div>
                            ) : null}
                            {posSettings && !locked ? (
                                <Input
                                    id="pos-opening-cash"
                                    label={t('session.openingCash')}
                                    value={cash}
                                    type={EInputType.number}
                                    onChange={(e) => {
                                        setTypedCash(e.target.value);
                                        setInvalidCash(false);
                                    }}
                                    required
                                    hintText={invalidCash ? t('session.invalidAmount') : undefined}
                                    error={invalidCash}
                                />
                            ) : null}
                            <Button
                                id="pos-open-session"
                                htmlType="submit"
                                type={EButtonType.primary}
                                size={EButtonSize.large}
                                text={t('session.open')}
                                isLoading={posSettingsLoading || openMutation.isPending}
                                disabled={!posSettings}
                                className="w-full font-semibold"
                            />
                        </form>
                        <Div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-gray-100 bg-gray-50 px-6 py-3">
                            {lastClosed?.closedAt ? (
                                <Div className="flex min-w-0 flex-col">
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('dashboard.lastClosingDate')}
                                    </Label>
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-gray-800"
                                        className="font-medium tabular-nums"
                                    >
                                        {formatPosDateTime(lastClosed.closedAt)}
                                    </Label>
                                </Div>
                            ) : null}
                            <Link
                                id="pos-closed-shortcut"
                                href={shortcut.href}
                                className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-gray-600 hover:bg-gray-200/60 hover:text-gray-900"
                            >
                                <Icon name={shortcut.icon} size={ESize.xs} color="text-gray-500" />
                                {shortcut.label}
                            </Link>
                        </Div>
                    </Div>
                </Div>
            </Div>
        </>
    );
}
