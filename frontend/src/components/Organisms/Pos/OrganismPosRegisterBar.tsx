'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import PosStudentQrModal from '@/components/Modals/PosStudentQrModal/PosStudentQrModal';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Div from '@/components/Primitives/Div/Div';
import Tooltip from '@/components/Primitives/Tooltip/Tooltip';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import ModuleSwitcher from '@/components/Organisms/ModuleSwitcher/ModuleSwitcher';
import TopBarFrame from '@/components/Organisms/AppTopBar/TopBarFrame';
import NotificationBell from '@/components/Organisms/Notifications/NotificationBell';
import UserMenu from '@/components/Organisms/UserMenu/UserMenu';
import { useModal } from '@/contexts/ModalContext';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { PRESENCE_TODAY_QUERY_KEY } from '@/components/Organisms/Pos/OrganismPosPresenceList';
import { fetchPresenceToday, fetchSubscriptionSummary } from '@/lib/pos-api';
import { usePathname } from '@/i18n/navigation';
import { moduleForPath, modulesForRole } from '@/lib/navigation';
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
    connectingAfficheur?: boolean;
    scanner?: 'ready' | 'busy';
}

export default function OrganismPosRegisterBar({
    ordersCount,
    onOrders,
    onPresence,
    onMemberships,
    onCloseSession,
    onConnectAfficheur,
    afficheurConnected,
    tillDisabled = false,
    connectingAfficheur = false,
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
    const tStudentQr = useTranslations('pos.studentQr');
    const studentQrModal = useModal();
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
    const pathname = usePathname();
    const modules = modulesForRole(session?.user?.role);
    const currentModule = moduleForPath(pathname) ?? modules[0];
    // Cashiers have nothing in the caisse module beyond the till, so their shortcut leaves it.
    const shortcut = isAdmin
        ? { href: Routes.Pos.sessions, label: t('goToSessions'), icon: IconComponentsEnum.layers }
        : { href: Routes.Calendar, label: t('goToReservations'), icon: IconComponentsEnum.calendar };

    return (
        <>
        {studentQrModal.modalPortal(<PosStudentQrModal />)}
        <TopBarFrame
            variant="till"
            homeHref={isAdmin ? Routes.Pos.sessions : Routes.Launcher}
            switcher={currentModule ? <ModuleSwitcher current={currentModule} modules={modules} /> : null}
            actions={
                <>
                {scanner ? (
                    <span
                        role="status"
                        title={scanner === 'busy' ? t('passQrScanningShort') : t('scannerReady')}
                        className="flex size-6 shrink-0 items-center justify-center"
                    >
                        <span
                            aria-hidden="true"
                            className={`size-2.5 rounded-full ${scanner === 'busy' ? 'bg-warning-500' : 'bg-success-500'}`}
                        />
                        <span className="sr-only">{scanner === 'busy' ? t('passQrScanningShort') : t('scannerReady')}</span>
                    </span>
                ) : null}

                <Tooltip content={t('orders')} placement="bottom">
                    <button
                        id="pos-register-orders"
                        type="button"
                        onClick={onOrders}
                        disabled={tillDisabled}
                        aria-label={t('orders')}
                        className="relative inline-flex size-11 sm:size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
                    >
                        <Icon name={IconComponentsEnum.filetext} size={ESize.sm} color="text-gray-600" />
                        {ordersCount > 0 ? (
                            <Label
                                variant={EVariantLabel.caption}
                                color="text-white"
                                className="absolute -end-1.5 -top-1.5 min-w-4 rounded-full bg-primary-500 px-1 text-center"
                            >
                                {ordersCount > 99 ? '99+' : ordersCount}
                            </Label>
                        ) : null}
                    </button>
                </Tooltip>

                <Tooltip content={tPresence('title')} placement="bottom">
                    <button
                        id="pos-register-presence"
                        type="button"
                        onClick={onPresence}
                        disabled={tillDisabled}
                        aria-label={tPresence('title')}
                        className="relative inline-flex size-11 sm:size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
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
                </Tooltip>

                <Tooltip content={tMemberships('title')} placement="bottom">
                    <button
                        id="pos-register-memberships"
                        type="button"
                        onClick={onMemberships}
                        disabled={tillDisabled}
                        aria-label={tMemberships('title')}
                        className="relative inline-flex size-11 sm:size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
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
                </Tooltip>

                {/* Signing a student in needs no open session, so this one stays usable on a closed till. */}
                <Tooltip content={tStudentQr('title')} placement="bottom">
                    <button
                        id="pos-register-student-qr"
                        type="button"
                        onClick={studentQrModal.openModal}
                        aria-label={tStudentQr('title')}
                        className="inline-flex size-11 sm:size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
                    >
                        <Icon name={IconComponentsEnum.qrCode} size={ESize.sm} color="text-gray-600" />
                    </button>
                </Tooltip>

                <NotificationBell />

                <Div className="hidden h-5 w-px bg-gray-200 md:block" />

                {/* Explicit action buttons: Afficheur, sessions or reservations & Clôturer la session */}
                <Div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <Tooltip content={afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')} placement="bottom">
                        <button
                            id="pos-register-connect-afficheur"
                            type="button"
                            onClick={onConnectAfficheur}
                            disabled={tillDisabled || connectingAfficheur}
                            aria-busy={connectingAfficheur || undefined}
                            aria-label={afficheurConnected ? t('afficheurConnected') : t('connectAfficheur')}
                            className={
                                afficheurConnected
                                    ? 'inline-flex max-sm:hidden size-11 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-success-200 bg-success-50 shadow-2xs transition-all hover:border-success-300 hover:bg-success-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer'
                                    : 'inline-flex max-sm:hidden size-11 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer'
                            }
                        >
                            {connectingAfficheur ? (
                                <Spinner size={ESize.sm} color="text-primary-500" />
                            ) : (
                                <Icon
                                    name={IconComponentsEnum.eye}
                                    size={ESize.sm}
                                    color={afficheurConnected ? 'text-success-600' : 'text-gray-600'}
                                />
                            )}
                        </button>
                    </Tooltip>

                    <Tooltip content={shortcut.label} placement="bottom">
                        <Link
                            id="pos-register-link-caisse"
                            href={shortcut.href}
                            aria-label={shortcut.label}
                            // No room on phones, where the module switcher leads to the same places.
                            className="inline-flex max-sm:hidden size-11 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white shadow-2xs transition-all hover:border-gray-300 hover:bg-gray-50"
                        >
                            <Icon name={shortcut.icon} size={ESize.sm} color="text-gray-600" />
                        </Link>
                    </Tooltip>

                    {/* Distinct Close session button */}
                    <Tooltip content={t('closeSession')} placement="bottom">
                        <button
                            id="pos-register-close-session"
                            type="button"
                            onClick={onCloseSession}
                            disabled={tillDisabled}
                            aria-label={t('closeSession')}
                            className="inline-flex size-11 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-danger-200 bg-danger-50 shadow-2xs transition-all hover:border-danger-300 hover:bg-danger-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        >
                            <Icon name={IconComponentsEnum.lock} size={ESize.sm} color="text-danger-600" />
                        </button>
                    </Tooltip>
                </Div>

                </>
            }
            account={<UserMenu name={userName} />}
        />
        </>
    );
}
