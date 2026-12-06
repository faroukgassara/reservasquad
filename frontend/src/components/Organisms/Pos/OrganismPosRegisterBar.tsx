'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import NotificationBell from '@/components/Organisms/Notifications/NotificationBell';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { PRESENCE_TODAY_QUERY_KEY } from '@/components/Organisms/Pos/OrganismPosPresenceList';
import { fetchPresenceToday } from '@/lib/pos-api';
import { Routes } from '@/lib/routes';

interface IOrganismPosRegisterBar {
    sessionNumber: number;
    ordersCount: number;
    onOrders: () => void;
    onPresence: () => void;
    onCloseSession: () => void;
    onConnectAfficheur: () => void;
    afficheurConnected: boolean;
}

const TAB_BASE = 'flex min-h-10 items-center gap-2 rounded-lg px-3 py-1.5 transition-colors sm:min-h-0';

export default function OrganismPosRegisterBar({
    sessionNumber,
    ordersCount,
    onOrders,
    onPresence,
    onCloseSession,
    onConnectAfficheur,
    afficheurConnected,
}: Readonly<IOrganismPosRegisterBar>) {
    const t = useTranslations('pos.register');
    const tPresence = useTranslations('pos.presence');
    const tCommon = useTranslations('common');
    const { data: presence } = useQuery({
        queryKey: PRESENCE_TODAY_QUERY_KEY,
        queryFn: fetchPresenceToday,
        refetchInterval: 30_000,
    });
    const presentCount = presence?.count ?? 0;
    const { data: session } = useSession();

    const firstName = session?.user?.firstName ?? '';
    const lastName = session?.user?.lastName ?? '';
    const userName = [firstName, lastName].filter(Boolean).join(' ');
    const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

    return (
        <header className="flex w-full shrink-0 items-center justify-between gap-2 border-b border-gray-200 bg-white px-3 py-2 sm:gap-3 sm:px-4">
            {/* Left section: Logo + Tabs */}
            <Div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <Link href={Routes.Pos.index} className="hidden shrink-0 items-center min-[400px]:flex">
                    <BrandLogo
                        alt={tCommon('brandLogoAlt')}
                        height={26}
                        className="w-auto object-contain"
                        priority
                    />
                </Link>

                <Div className="hidden h-6 w-px bg-gray-200 sm:block" />

                <nav className="flex shrink-0 items-center gap-1 rounded-xl bg-gray-100 p-1">
                    <Div className={`${TAB_BASE} bg-white shadow-sm`}>
                        <Icon name={IconComponentsEnum.shoppingCart} size={ESize.sm} color="text-primary-500" />
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="hidden font-semibold sm:inline">
                            {t('registerTab')}
                        </Label>
                    </Div>
                    <button
                        id="pos-register-orders"
                        type="button"
                        onClick={onOrders}
                        aria-label={t('orders')}
                        className={`${TAB_BASE} hover:bg-white/70 cursor-pointer`}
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
            </Div>

            {/* Right section: Session info, Controls, Action buttons & Avatar */}
            <Div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <Div className="hidden items-center gap-2 rounded-full border border-success-200 bg-success-50 px-3 py-1 lg:flex shrink-0">
                    <span className="size-2 rounded-full bg-success-500" />
                    <Label variant={EVariantLabel.caption} color="text-success-700" className="font-medium whitespace-nowrap">
                        {t('sessionNumber', { number: sessionNumber })}
                    </Label>
                </Div>

                <button
                    id="pos-register-presence"
                    type="button"
                    onClick={onPresence}
                    title={tPresence('title')}
                    aria-label={tPresence('title')}
                    className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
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

                <NotificationBell />

                <Div className="hidden items-center gap-2 md:flex shrink-0">
                    <LanguageSwitcher menuPlacement="top" className="w-auto" />
                    <ThemeToggle />
                </Div>

                <Div className="hidden h-5 w-px bg-gray-200 md:block" />

                {/* Explicit action buttons: Afficheur, Bureau caisse & Clôturer la session */}
                <Div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                        id="pos-register-connect-afficheur"
                        type="button"
                        onClick={onConnectAfficheur}
                        title={afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')}
                        aria-label={afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')}
                        className={
                            afficheurConnected
                                ? 'inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-2.5 sm:px-3 text-xs font-semibold text-success-700 shadow-2xs transition-all hover:border-success-300 hover:bg-success-100 cursor-pointer'
                                : 'inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 sm:px-3 text-xs font-semibold text-gray-700 shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 cursor-pointer'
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

                    {/* Neutral Link to /caisse */}
                    <Link
                        id="pos-register-link-caisse"
                        href={Routes.Pos.index}
                        title={t('goToCaisse')}
                        aria-label={t('goToCaisse')}
                        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 sm:px-3 text-xs font-semibold text-gray-700 shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900"
                    >
                        <Icon name={IconComponentsEnum.layers} size={ESize.xs} color="text-gray-600" />
                        <span className="hidden xl:inline">{t('goToCaisse')}</span>
                    </Link>

                    {/* Distinct Close session button */}
                    <button
                        id="pos-register-close-session"
                        type="button"
                        onClick={onCloseSession}
                        title={t('closeSession')}
                        aria-label={t('closeSession')}
                        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-2.5 sm:px-3 text-xs font-semibold text-danger-700 shadow-2xs transition-all hover:border-danger-300 hover:bg-danger-100 hover:text-danger-800 cursor-pointer"
                    >
                        <Icon name={IconComponentsEnum.lock} size={ESize.xs} color="text-danger-600" />
                        <span className="hidden sm:inline">{t('closeSession')}</span>
                    </button>
                </Div>

                <Div className="hidden h-5 w-px bg-gray-200 sm:block" />

                {/* User Avatar only (placed on the far right) */}
                <Div
                    id="pos-register-user-avatar"
                    title={userName || 'Utilisateur'}
                    aria-label={userName || 'Utilisateur'}
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-600 text-white font-semibold text-xs shadow-2xs select-none"
                >
                    {initials ? (
                        <span className="font-bold text-white text-xs leading-none">
                            {initials}
                        </span>
                    ) : (
                        <Icon name={IconComponentsEnum.user} size={ESize.sm} color="text-white" />
                    )}
                </Div>
            </Div>
        </header>
    );
}
