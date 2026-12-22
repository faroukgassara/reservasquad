'use client';

import { twMerge } from 'tailwind-merge';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { useArcadeStats, useWaitingGames } from '@/features/espace-games/hooks/useArcade';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import { ARCADE_GAMES } from '@/features/espace-games/lib/arcade/games';
import { RANK_NAMES } from '@/features/espace-games/lib/arcade/names';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { ArcadeArt, GROUNDS } from './ArcadeArt';
import { Medal } from './Rank';

/** The ranked games, with the student's own rank once there is one. */
export function ArcadePosters() {
    const { locale, t } = useTranslation();
    const format = useFormatPoints();
    const stats = useArcadeStats();
    useWaitingGames();

    return (
        <ul className="grid gap-4 sm:grid-cols-2">
            {ARCADE_GAMES.map(({ id, slug, title, description }) => {
                const mine = stats.find(({ game }) => game === id);
                const rank = mine?.rank.index ?? 0;
                return (
                    <li key={id}>
                        <Link
                            href={Routes.Espace.game(slug)}
                            style={{ background: GROUNDS[id].card }}
                            className="flex h-full flex-col overflow-hidden rounded-[28px] text-[#fff] transition-transform duration-200 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary-500 active:scale-[.98] motion-reduce:transition-none"
                        >
                            <ArcadeArt game={id} className="aspect-[8/5] flex-none" />
                            <span className="flex flex-1 flex-col items-start gap-1.5 p-5">
                                <span className="ds-heading font-heading text-2xl leading-tight font-extrabold laptop:text-[28px]">
                                    {t(title)}
                                </span>
                                <span>{t(description)}</span>
                                {/* Its place is kept while it loads: the page does not jump. */}
                                <span className={twMerge('mt-1 flex items-center gap-2 text-sm', !mine && 'invisible')}>
                                    <Medal rank={rank} className="size-9" />
                                    <span>
                                        <b className="block text-[15px]">
                                            {t('arcadeRank', { rank: RANK_NAMES[locale][rank] })}
                                        </b>
                                        {mine?.best
                                            ? t('arcadeBestScore', { points: format(mine.best) })
                                            : t('arcadeNoScore')}
                                    </span>
                                </span>
                                <span className="mt-auto pt-3">
                                    <span className="inline-flex min-h-[46px] items-center rounded-[14px] bg-[#fff] px-6 font-bold text-[#1d2a5c]">
                                        {t('play')}
                                    </span>
                                </span>
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
