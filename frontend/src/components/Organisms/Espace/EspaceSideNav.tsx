'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import logoOnDark from '@/assets/images/bibliosquad-logo-dark.png';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import { UnreadBadge, useUnreadMessages } from '@/components/Organisms/Espace/EspaceMessagesLink';
import EspaceNotificationBell from '@/components/Organisms/Espace/EspaceNotificationBell';
import EspaceRailPreferences from '@/components/Organisms/Espace/EspaceRailPreferences';
import { isEspaceNavActive, useEspaceNavLinks } from '@/components/Organisms/Espace/EspaceNavLinks';
import { EspaceYearEndLogo, EspaceYearEndRailScene } from '@/components/Organisms/Espace/EspaceYearEnd';
import { ESize, EVariantLabel } from '@/Enum/Enum';
import { Link, usePathname } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

export default function EspaceSideNav() {
    const t = useTranslations('espace');
    const tCommon = useTranslations('common');
    const pathname = usePathname();
    const navLinks = useEspaceNavLinks();
    const { data: session } = useSession();
    const unread = useUnreadMessages();

    return (
        <aside className="sticky top-0 z-30 hidden h-dvh w-56 shrink-0 flex-col border-e border-primary-600 bg-primary-500 px-3 pb-5 pt-7 laptop:flex xl:w-60">
            <Link
                href={Routes.Espace.index}
                className="ms-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
                <EspaceYearEndLogo>
                    <Image
                        src={logoOnDark}
                        alt={tCommon('brandLogoAlt')}
                        height={26}
                        className="h-7 w-auto"
                        priority
                    />
                </EspaceYearEndLogo>
            </Link>

            <nav aria-label={t('nav.label')} className="mt-10 flex flex-1 flex-col gap-0.5">
                {navLinks.map((link) => {
                    const active = isEspaceNavActive(pathname, link.href);
                    return (
                        <Link
                            key={link.href}
                            href={link.href}
                            aria-current={active ? 'page' : undefined}
                            className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                                active ? 'bg-white/12 text-white' : 'text-primary-100 hover:bg-white/6 hover:text-white'
                            }`}
                        >
                            {active ? (
                                <motion.span
                                    layoutId="espace-side-indicator"
                                    className="absolute start-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-accent-500"
                                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                                />
                            ) : null}
                            <Icon
                                name={link.icon}
                                size={ESize.md}
                                color={active ? 'text-white' : 'text-primary-100'}
                            />
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color={active ? 'text-white' : 'text-primary-100'}
                            >
                                {t(link.labelKey)}
                            </Label>
                            {link.href === Routes.Espace.messages && unread > 0 ? (
                                <>
                                    <UnreadBadge count={unread} className="ms-auto" />
                                    <span className="sr-only">{t('messages.linkUnread', { count: unread })}</span>
                                </>
                            ) : null}
                        </Link>
                    );
                })}
            </nav>

            <EspaceYearEndRailScene />

            <div className="mb-2 mt-auto flex justify-end px-1">
                <EspaceNotificationBell tone="onDark" />
            </div>
            <EspaceRailPreferences className="mb-3 px-1" />

            <Link
                href={Routes.Espace.profil}
                className="flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
                <EspaceAvatar
                    firstName={session?.user?.firstName ?? ''}
                    lastName={session?.user?.lastName ?? ''}
                    tone="light"
                    size="sm"
                />
                <span className="min-w-0">
                    <Label variant={EVariantLabel.bodySmall} color="text-white" className="block truncate">
                        {`${session?.user?.firstName ?? ''} ${session?.user?.lastName ?? ''}`.trim() ||
                            t('nav.profile')}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-primary-100" className="block truncate">
                        {session?.user?.email ?? ''}
                    </Label>
                </span>
            </Link>
        </aside>
    );
}
