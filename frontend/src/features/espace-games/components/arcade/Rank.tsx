'use client';

import type { CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { twMerge } from 'tailwind-merge';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import type { GameStats } from '@/features/espace-games/lib/arcade/api';
import { RANK_NAMES } from '@/features/espace-games/lib/arcade/names';
import styles from './arcade.module.css';

/** Face and shade of each medal, bronze first. */
const MEDALS = [
    ['#c98a57', '#8a5530'],
    ['#c3c9d6', '#7f889b'],
    ['#f2bd3a', '#a9780b'],
    ['#59c6e8', '#1c7596'],
    ['#e8483b', '#8f1a14'],
] as const;
const LEGEND = MEDALS.length - 1;

export function Medal({ rank, className }: Readonly<{ rank: number; className?: string }>) {
    const [face, shade] = MEDALS[rank];
    return (
        <svg viewBox="0 0 56 56" aria-hidden="true" className={twMerge('size-14 flex-none', className)}>
            <path d="M16 2h10l4 18H20zM40 2H30l-4 18h10z" fill={rank === LEGEND ? '#f2bd3a' : '#e8483b'} />
            <circle cx="28" cy="35" r="19" fill={shade} />
            <circle cx="28" cy="33.5" r="18" fill={face} />
            <circle cx="28" cy="33.5" r="13.5" fill="none" stroke={shade} strokeWidth="1.6" opacity=".55" />
            <path d="m28 23.5 3.1 6.5 7.1.9-5.2 4.9 1.3 7.1-6.3-3.5-6.3 3.5 1.3-7.1-5.2-4.9 7.1-.9z" fill="#fff" />
        </svg>
    );
}

/** The rank of the student in a game, and what is missing for the next one. */
export function RankProgress({
    stats,
    before = 0,
    isNew = false,
    className,
}: Readonly<{
    stats: GameStats;
    /** Points before the game that has just ended: the bar grows from there. */
    before?: number;
    isNew?: boolean;
    className?: string;
}>) {
    const { locale, t } = useTranslation();
    const format = useFormatPoints();
    const { index, from, next } = stats.rank;
    const name = RANK_NAMES[locale][index];
    const part = (points: number) => (next === null ? 1 : Math.min(1, Math.max(0, (points - from) / (next - from))));

    return (
        <div className={twMerge('flex items-center gap-3', className)}>
            <span className={isNew ? styles.newRank : undefined}>
                <Medal rank={index} />
            </span>
            <div className="min-w-0 flex-1">
                <p className="font-heading text-lg leading-tight font-extrabold">
                    {isNew ? t('arcadeNewRank', { rank: name }) : t('arcadeRank', { rank: name })}
                </p>
                <span className="my-1.5 block h-2.5 overflow-hidden rounded-full bg-gray-900/15">
                    <motion.span
                        className="block h-full origin-left rounded-full bg-(--shade) rtl:origin-right dark:bg-(--face)"
                        style={{ '--face': MEDALS[index][0], '--shade': MEDALS[index][1] } as CSSProperties}
                        initial={{ scaleX: part(before) }}
                        animate={{ scaleX: part(stats.points) }}
                        transition={{ duration: 0.9, delay: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    />
                </span>
                <p className="text-sm text-gray-600">
                    {next === null
                        ? t('arcadeTopRank')
                        : t('arcadeNextRank', {
                              points: format(next - stats.points),
                              rank: RANK_NAMES[locale][index + 1],
                          })}
                </p>
            </div>
        </div>
    );
}
