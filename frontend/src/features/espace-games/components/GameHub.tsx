'use client';

import { Link } from '@/i18n/navigation';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import { GAMES } from '@/features/espace-games/lib/games';
import { Routes } from '@/lib/routes';
import { Header } from './Header';
import { modeLabels } from './ModeTabs';

export function GameHub() {
    const { t } = useTranslation();

    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
            <Header icon="🎲" title={t('hubTitle')} tagline={t('hubTagline')} />
            <ul className="grid gap-4 sm:grid-cols-2">
                {GAMES.map((game) => (
                    <li key={game.slug}>
                        <Link
                            href={Routes.Espace.game(game.slug)}
                            className="group flex h-full flex-col gap-4 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/50 motion-reduce:hover:translate-y-0 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-amber-600"
                        >
                            <span aria-hidden="true" className="text-5xl">
                                {game.icon}
                            </span>
                            <span className="flex flex-col gap-1">
                                <span className="text-xl font-bold">{t(game.title)}</span>
                                <span className="text-stone-600 dark:text-stone-400">{t(game.description)}</span>
                            </span>
                            <span className="mt-auto flex flex-wrap items-center justify-between gap-2">
                                <span className="flex gap-1.5">
                                    {game.modes.map((mode) => (
                                        <span
                                            key={mode}
                                            className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                                        >
                                            {t(modeLabels[mode])}
                                        </span>
                                    ))}
                                </span>
                                <span className="font-semibold text-amber-600 dark:text-amber-400">
                                    {t('play')}{' '}
                                    <span
                                        aria-hidden="true"
                                        className="inline-block transition group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                                    >
                                        →
                                    </span>
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
