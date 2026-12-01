'use client';

import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';

interface HeaderProps {
    icon: string;
    title: string;
    tagline: string;
    /** Shows a link back to the game hub. */
    showBackLink?: boolean;
}

export function Header({ icon, title, tagline, showBackLink = false }: HeaderProps) {
    const { t } = useTranslation();

    return (
        <header className="flex flex-col gap-4">
            {showBackLink ? (
                <Link
                    href={Routes.Espace.games}
                    className="-ms-2 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-stone-600 transition hover:text-stone-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/50 dark:text-stone-400 dark:hover:text-stone-100"
                >
                    <span aria-hidden="true" className="rtl:rotate-180">
                        ←
                    </span>
                    {t('allGames')}
                </Link>
            ) : null}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="text-3xl sm:text-4xl">
                        {icon}
                    </span>
                    <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
                </div>
                <p className="text-stone-600 dark:text-stone-400">{tagline}</p>
            </div>
        </header>
    );
}
