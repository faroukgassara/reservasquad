'use client';

import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import Label from '@/components/Primitives/Label/Label';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import EspaceNotificationBell from '@/components/Organisms/Espace/EspaceNotificationBell';
import { EspaceYearEndLogo } from '@/components/Organisms/Espace/EspaceYearEnd';
import { EVariantLabel } from '@/Enum/Enum';
import { Link, usePathname } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

const TITLE_KEYS: Record<string, 'classement.title' | 'profil.title' | 'games.title'> = {
    [Routes.Espace.classement]: 'classement.title',
    [Routes.Espace.profil]: 'profil.title',
    [Routes.Espace.games]: 'games.title',
};

export default function EspaceHeader() {
    const t = useTranslations('espace');
    const tCommon = useTranslations('common');
    const pathname = usePathname();
    const { data: session } = useSession();

    const titleKey =
        TITLE_KEYS[pathname] ?? (pathname.startsWith(Routes.Espace.games) ? ('games.title' as const) : undefined);

    return (
        <header className="sticky top-0 z-10 flex h-18 items-center justify-between gap-3 border-b border-gray-200/80 bg-gray-25/95 px-4 backdrop-blur-md pt-[env(safe-area-inset-top)] tablet:px-8 laptop:hidden">
            {titleKey ? (
                <Label as="span" variant={EVariantLabel.h6} color="text-gray-900" className="truncate">
                    {t(titleKey)}
                </Label>
            ) : (
                <EspaceYearEndLogo>
                    <BrandLogo alt={tCommon('brandLogoAlt')} height={26} className="w-auto" priority />
                </EspaceYearEndLogo>
            )}
            <div className="flex shrink-0 items-center gap-2">
                <EspaceNotificationBell />
                <LanguageSwitcher flag menuPlacement="top" />
                <ThemeToggle />
                <Link
                    href={Routes.Espace.profil}
                    aria-label={t('nav.profile')}
                    className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                >
                    <EspaceAvatar
                        firstName={session?.user?.firstName ?? ''}
                        lastName={session?.user?.lastName ?? ''}
                        tone="navy"
                        size="sm"
                    />
                </Link>
            </div>
        </header>
    );
}
