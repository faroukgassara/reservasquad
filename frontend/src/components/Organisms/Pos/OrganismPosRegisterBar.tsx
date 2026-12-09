'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import NotificationBell from '@/components/Organisms/Notifications/NotificationBell';
import UserMenu from '@/components/Organisms/UserMenu/UserMenu';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { PRESENCE_TODAY_QUERY_KEY } from '@/components/Organisms/Pos/OrganismPosPresenceList';
import { fetchPresenceToday, fetchSubscriptionSummary } from '@/lib/pos-api';
import { Routes } from '@/lib/routes';

interface IOrganismPosRegisterBar {
    ordersCount: number;
    onOrders: () => void;
    onPresence: () => void;
    onMemberships: () => void;
    onCloseSession: () => void;
    onConnectAfficheur: () => void;
    afficheurConnected: boolean;
    /** No open session: only the till controls are disabled, navigation and account stay usable. */
    tillDisabled?: boolean;
    scanner?: 'ready' | 'busy';
}

const TAB_BASE = 'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-3 py-1.5 transition-colors';

export default function OrganismPosRegisterBar({
    ordersCount,
    onOrders,
    onPresence,
    onMemberships,
    onCloseSession,
    onConnectAfficheur,
    afficheurConnected,
    tillDisabled = false,
    scanner,
}: Readonly<IOrganismPosRegisterBar>) {
    const t = useTranslations('pos.register');
    const tPresence = useTranslations('pos.presence');
    const tCommon = useTranslations('common');
    const { data: presence } = useQuery({
        queryKey: PRESENCE_TODAY_QUERY_KEY,
        queryFn: fetchPresenceToday,
        refetchInterval: 30_000,
        enabled: !tillDisabled,
    });
    const presentCount = presence?.count ?? 0;
    const tMemberships = useTranslations('pos.memberships');
    const { data: memberships } = useQuery({
        queryKey: ['subscriptions-summary'],
        queryFn: fetchSubscriptionSummary,
        refetchInterval: 5 * 60_000,
    });
    const expiringCount = memberships?.expiring ?? 0;
    const { data: session } = useSession();
    const userName =
        [session?.user?.firstName, session?.user?.lastName].filter(Boolean).join(' ') || tCommon('userFallback');
    const isAdmin = session?.user?.role === 'ADMIN';
    // Cashiers have nothing in the caisse module beyond the till, so their shortcut leaves it.
    const shortcut = isAdmin
        ? { href: Routes.Pos.sessions, label: t('goToSessions'), icon: IconComponentsEnum.layers }
        : { href: Routes.Calendar, label: t('goToReservations'), icon: IconComponentsEnum.calendar };

    return (
        <header className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-white px-3 py-2 sm:gap-3 sm:px-4">
            {/* Left section: Logo + Tabs */}
            <Div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <Link href={isAdmin ? Routes.Pos.sessions : Routes.Launcher} className="hidden shrink-0 items-center sm:flex">
                    <BrandLogo
                        alt={tCommon('brandLogoAlt')}
                        height={26}
                        className="w-auto object-contain"
                        priority
                    />
                </Link>

                <Div className="hidden h-6 w-px bg-gray-200 sm:block" />

                <nav className="flex shrink-0 items-center gap-1 rounded-xl bg-gray-100 p-1">
                    <Div className={`${TAB_BASE} bg-white shadow-sm max-sm:hidden`}>
                        <Icon name={IconComponentsEnum.shoppingCart} size={ESize.sm} color="text-primary-500" />
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="hidden font-semibold sm:inline">
                            {t('registerTab')}
                        </Label>
                    </Div>
                    <button
                        id="pos-register-orders"
                        type="button"
                        onClick={onOrders}
                        disabled={tillDisabled}
                        aria-label={t('orders')}
                        className={`${TAB_BASE} hover:bg-white/70 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                        <Icon name={IconComponentsEnum.filetext} size={ESize.sm} color="text-gray-500" />
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="hidden font-medium sm:inline">
                            {t('orders')}
                        </Label>
                        {ordersCount > 0 ? (
                            <Label
                                variant={EVariantLabel.caption}
                                color="text-white"
                                className="min-w-5 rounded-full bg-primary-500 px-1.5 text-center font-semibold"
                            >
                                {ordersCount}
                            </Label>
                        ) : null}
                    </button>
                </nav>

                {scanner ? (
                    <span role="status" title={t('passQrHint')} className="flex items-center gap-1.5">
                        <span
                            aria-hidden="true"
                            className={`size-2.5 rounded-full ${scanner === 'busy' ? 'bg-warning-500' : 'bg-success-500'}`}
                        />
                        <span className="sr-only text-xs font-medium text-gray-600 laptop:not-sr-only">
                            {scanner === 'busy' ? t('passQrScanningShort') : t('scannerReady')}
                        </span>
                    </span>
                ) : null}
            </Div>

            {/* Right section: controls, action buttons & account menu */}
            <Div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-2">
                <button
                    id="pos-register-presence"
                    type="button"
                    onClick={onPresence}
                    disabled={tillDisabled}
                    title={tPresence('title')}
                    aria-label={tPresence('title')}
                    className="relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
                >
                    <Icon name={IconComponentsEnum.userCheck} size={ESize.sm} color="text-gray-600" />
                    {presentCount > 0 ? (
                        <Label
                            variant={EVariantLabel.caption}
                            color="text-white"
                            className="absolute -end-1.5 -top-1.5 min-w-4 rounded-full bg-primary-500 px-1 text-center"
                        >
                            {presentCount > 99 ? '99+' : presentCount}
                        </Label>
                    ) : null}
                </button>

                <button
                    id="pos-register-memberships"
                    type="button"
                    onClick={onMemberships}
                    disabled={tillDisabled}
                    title={tMemberships('title')}
                    aria-label={tMemberships('title')}
                    className="relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
                >
                    <Icon name={IconComponentsEnum.idCard} size={ESize.sm} color="text-gray-600" />
                    {expiringCount > 0 ? (
                        <Label
                            variant={EVariantLabel.caption}
                            color="text-white"
                            className="absolute -end-1.5 -top-1.5 min-w-4 rounded-full bg-solid-warning px-1 text-center"
                        >
                            {expiringCount > 99 ? '99+' : expiringCount}
                        </Label>
                    ) : null}
                </button>

                <NotificationBell />

                <Div className="hidden h-5 w-px bg-gray-200 md:block" />

                {/* Explicit action buttons: Afficheur, sessions or reservations & Clôturer la session */}
                <Div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                        id="pos-register-connect-afficheur"
                        type="button"
                        onClick={onConnectAfficheur}
                        disabled={tillDisabled}
                        title={afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')}
                        aria-label={afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')}
                        className={
                            afficheurConnected
                                ? 'inline-flex max-sm:hidden h-11 min-w-11 shrink-0 justify-center disabled:cursor-not-allowed disabled:opacity-40 items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-2.5 sm:px-3 text-xs font-semibold text-success-700 shadow-2xs transition-all hover:border-success-300 hover:bg-success-100 cursor-pointer'
                                : 'inline-flex max-sm:hidden h-11 min-w-11 shrink-0 justify-center disabled:cursor-not-allowed disabled:opacity-40 items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 sm:px-3 text-xs font-semibold text-gray-700 shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 cursor-pointer'
                        }
                    >
                        <Icon
                            name={IconComponentsEnum.eye}
                            size={ESize.xs}
                            color={afficheurConnected ? 'text-success-600' : 'text-gray-600'}
                        />
                        <span className="hidden xl:inline">
                            {afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')}
                        </span>
                    </button>

                    <Link
                        id="pos-register-link-caisse"
                        href={shortcut.href}
                        title={shortcut.label}
                        aria-label={shortcut.label}
                        className="inline-flex h-11 min-w-11 shrink-0 justify-center disabled:cursor-not-allowed disabled:opacity-40 items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 sm:px-3 text-xs font-semibold text-gray-700 shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900"
                    >
                        <Icon name={shortcut.icon} size={ESize.xs} color="text-gray-600" />
                        <span className="hidden whitespace-nowrap sm:inline">{shortcut.label}</span>
                    </Link>

                    {/* Distinct Close session button */}
                    <button
                        id="pos-register-close-session"
                        type="button"
                        onClick={onCloseSession}
                        disabled={tillDisabled}
                        title={t('closeSession')}
                        aria-label={t('closeSession')}
                        className="inline-flex h-11 min-w-11 shrink-0 justify-center disabled:cursor-not-allowed disabled:opacity-40 items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-2.5 sm:px-3 text-xs font-semibold text-danger-700 shadow-2xs transition-all hover:border-danger-300 hover:bg-danger-100 hover:text-danger-800 cursor-pointer"
                    >
                        <Icon name={IconComponentsEnum.lock} size={ESize.xs} color="text-danger-600" />
                        <span className="hidden whitespace-nowrap sm:inline">{t('closeSession')}</span>
                    </button>
                </Div>

                <Div className="hidden h-5 w-px bg-gray-200 sm:block" />

                {/* Same avatar and account menu as the other top bar */}
                <UserMenu name={userName} />
            </Div>
        </header>
    );
}
