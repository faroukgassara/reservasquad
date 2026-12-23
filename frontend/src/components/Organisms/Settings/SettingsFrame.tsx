'use client';

import type { ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import WaitingCount from '@/components/Organisms/VisitRequests/WaitingCount';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link, usePathname } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useWaitingVisits } from '@/hooks/useWaitingVisits';

export type SettingsSection = 'allocation' | 'caisse' | 'presence' | 'wheel' | 'hours';
export const SETTINGS_SECTIONS: SettingsSection[] = ['allocation', 'caisse', 'presence', 'wheel', 'hours'];

type NavId = SettingsSection | 'notifications' | 'announcements' | 'newsletters' | 'visits';
type DirtySections = Partial<Record<NavId, boolean>>;

const ITEMS: { id: NavId; icon: IconComponentsEnum; href: string }[] = [
    // First: somebody waits for an answer. Further down, small screens would hide it.
    { id: 'visits', icon: IconComponentsEnum.phone, href: Routes.Settings.visits },
    { id: 'allocation', icon: IconComponentsEnum.layers, href: Routes.Settings.section('allocation') },
    { id: 'caisse', icon: IconComponentsEnum.shoppingCart, href: Routes.Settings.section('caisse') },
    { id: 'presence', icon: IconComponentsEnum.calendar, href: Routes.Settings.section('presence') },
    { id: 'wheel', icon: IconComponentsEnum.gift, href: Routes.Settings.section('wheel') },
    { id: 'hours', icon: IconComponentsEnum.clock, href: Routes.Settings.section('hours') },
    { id: 'notifications', icon: IconComponentsEnum.bell, href: Routes.Settings.notifications },
    { id: 'announcements', icon: IconComponentsEnum.info, href: Routes.Settings.announcements },
    { id: 'newsletters', icon: IconComponentsEnum.message, href: Routes.Settings.newsletters },
];

const isUnder = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** The section of /settings shown by ?tab= (Répartition by default). */
export function useSettingsSection(): SettingsSection {
    const tab = useSearchParams().get('tab');
    return SETTINGS_SECTIONS.includes(tab as SettingsSection) ? (tab as SettingsSection) : 'allocation';
}

function useActiveItem(): NavId {
    const pathname = usePathname();
    const section = useSettingsSection();
    if (isUnder(pathname, Routes.Settings.notifications)) return 'notifications';
    if (isUnder(pathname, Routes.Settings.announcements)) return 'announcements';
    if (isUnder(pathname, Routes.Settings.newsletters)) return 'newsletters';
    if (isUnder(pathname, Routes.Settings.visits)) return 'visits';
    return section;
}

function SettingsNav({ dirty }: Readonly<{ dirty: DirtySections }>) {
    const t = useTranslations('settings');
    const active = useActiveItem();
    const { waiting } = useWaitingVisits();
    return (
        <nav
            aria-label={t('title')}
            className="flex gap-2 overflow-x-auto lg:sticky lg:top-24 lg:flex-col lg:gap-1 lg:overflow-visible"
        >
            {ITEMS.map((item) => {
                const isActive = item.id === active;
                return (
                    <Link
                        key={item.id}
                        href={item.href}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-start transition-colors lg:w-full ${
                            isActive ? 'bg-white shadow-sm ring-1 ring-gray-200' : 'hover:bg-gray-50'
                        }`}
                    >
                        <Div
                            className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                                isActive ? 'bg-primary-500' : 'bg-gray-100 group-hover:bg-gray-200'
                            }`}
                        >
                            <Icon name={item.icon} size={ESize.sm} color={isActive ? 'text-white' : 'text-gray-500'} />
                        </Div>
                        <Div className="flex min-w-0 flex-col">
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color={isActive ? 'text-gray-900' : 'text-gray-600'}
                                className="font-semibold!"
                            >
                                {t(`nav.${item.id}`)}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="hidden lg:block">
                                {t(`nav.${item.id}Hint`)}
                            </Label>
                        </Div>
                        {dirty[item.id] ? (
                            <span
                                role="img"
                                aria-label={t('unsavedChanges')}
                                title={t('unsavedChanges')}
                                className="ms-auto size-2 shrink-0 rounded-full bg-warning-500"
                            />
                        ) : null}
                        {item.id === 'visits' ? <WaitingCount count={waiting} className="ms-auto" /> : null}
                    </Link>
                );
            })}
        </nav>
    );
}

/**
 * Paramètres layout: the section menu (Demandes de visite, Répartition, Caisse, Présences,
 * Notifications, Annonces, Newsletter) on the left, the section's content on the right.
 */
export default function SettingsFrame({
    children,
    dirty = {},
}: Readonly<{ children: ReactNode; dirty?: DirtySections }>) {
    // Leaving the settings page throws the drafts away, so ask first.
    const { dialog } = useLeaveGuard(Object.values(dirty).some(Boolean));
    return (
        <Div className="grid w-full gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
            <SettingsNav dirty={dirty} />
            <Div className="min-w-0">{children}</Div>
            {dialog}
        </Div>
    );
}
