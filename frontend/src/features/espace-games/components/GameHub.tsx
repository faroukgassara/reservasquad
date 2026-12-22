'use client';

import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import { Link } from '@/i18n/navigation';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import { GAMES } from '@/features/espace-games/lib/games';
import { Routes } from '@/lib/routes';
import { ArcadePosters } from './arcade/ArcadePosters';
import { GameIcon } from './GameIcon';
import { modeLabels } from './ModeTabs';

export function GameHub() {
    const { t } = useTranslation();

    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            <EspacePageHeader title={t('hubTitle')} />
            <ArcadePosters />
            <div className="mt-4">
                <h2 className="ds-heading font-heading text-xl font-bold">{t('hubClassics')}</h2>
                <p className="mt-1 text-gray-600">{t('hubTagline')}</p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
                {GAMES.map((game) => (
                    <li key={game.slug}>
                        <Link
                            href={Routes.Espace.game(game.slug)}
                            className="group flex h-full flex-col gap-4 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-primary-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500 motion-reduce:hover:translate-y-0"
                        >
                            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-25 text-primary-700">
                                <GameIcon name={game.icon} className="size-8" />
                            </span>
                            <span className="flex flex-col gap-1">
                                <span className="text-xl font-bold">{t(game.title)}</span>
                                <span className="text-gray-600">{t(game.description)}</span>
                            </span>
                            <span className="mt-auto flex flex-wrap items-center justify-between gap-2">
                                <span className="flex gap-1.5">
                                    {game.modes.map((mode) => (
                                        <span
                                            key={mode}
                                            className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600"
                                        >
                                            {t(modeLabels[mode])}
                                        </span>
                                    ))}
                                </span>
                                <span className="font-semibold text-accent-600">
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
