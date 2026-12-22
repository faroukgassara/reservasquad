'use client';

import { twMerge } from 'tailwind-merge';
import { CountUp } from '@/components/Organisms/Espace/EspaceProgress';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { Button } from '@/features/espace-games/components/Button';
import { Spinner } from '@/features/espace-games/components/Spinner';
import type { Ending, Outcome } from '@/features/espace-games/hooks/useArcadePlay';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import type { MessageKey } from '@/features/espace-games/lib/i18n';
import { useDialog } from '@/hooks/useDialog';
import styles from './arcade.module.css';
import { RankProgress } from './Rank';
import { RankingList, RankingTabs } from './Ranking';

/** Why there is no rank to show. */
const NOTES: Record<'kept' | 'refused' | 'cut', MessageKey> = {
    kept: 'arcadeKept',
    refused: 'arcadeRefused',
    cut: 'arcadeCut',
};

function Outcome({ outcome, score }: Readonly<{ outcome: Outcome; score: number }>) {
    const { t } = useTranslation();
    if (outcome === 'sending') {
        return (
            <p role="status" className="my-4 flex min-h-44 items-center justify-center gap-3 text-gray-600">
                <Spinner />
                {t('arcadeCounting')}
            </p>
        );
    }
    if (typeof outcome === 'string') {
        return (
            <p role="status" className="my-4 rounded-2xl bg-gray-100 p-4">
                {t(NOTES[outcome])}
            </p>
        );
    }
    const { stats, rankings, previousRank } = outcome;
    return (
        <>
            <RankProgress
                stats={stats}
                before={stats.points - score}
                isNew={stats.rank.index > previousRank}
                className={twMerge(styles.standing, 'my-3.5 rounded-2xl bg-gray-100 px-3.5 py-3')}
            />
            {rankings.allTime.entries.length > 0 ? (
                <RankingTabs isStacked className={twMerge(styles.rankings, 'mb-4 min-h-24 gap-2')}>
                    {(period) => <RankingList period={period} ranking={rankings[period]} opensOnMe />}
                </RankingTabs>
            ) : null}
        </>
    );
}

/** The end of a game: the score, the rank, the rankings, and another try. The buttons always stay in sight. */
export function EndSheet({
    ending,
    outcome,
    onReplay,
    onClose,
}: Readonly<{
    ending: Ending;
    outcome: Outcome;
    onReplay: () => void;
    onClose: () => void;
}>) {
    const { t } = useTranslation();
    const format = useFormatPoints();
    const dialogRef = useDialog(onClose);
    const isRecord = typeof outcome === 'object' && outcome.isRecord;

    return (
        <div
            className={twMerge(
                styles.veil,
                'absolute inset-0 z-20 flex touch-auto items-end justify-center bg-[#0a1030]/45 sm:items-center sm:p-4',
            )}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="arcade-ending"
                className={twMerge(
                    styles.sheet,
                    'flex max-h-[95%] w-full max-w-[460px] flex-col overflow-y-auto rounded-t-[28px] bg-white px-5 pt-5 text-gray-900 outline-none sm:rounded-[28px]',
                )}
            >
                <header className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h2 id="arcade-ending" className="font-heading text-[22px] leading-tight font-extrabold">
                            {ending.title}
                        </h2>
                        <p className="mt-0.5 text-[15px] text-gray-600">{ending.subtitle}</p>
                        {isRecord ? (
                            <span className="mt-1.5 inline-block rounded-[9px] bg-accent-500 px-2.5 py-1 text-sm font-bold text-white">
                                {t('arcadeNewRecord')}
                            </span>
                        ) : null}
                    </div>
                    <p className="grid flex-none text-end font-heading text-[42px] leading-none font-extrabold">
                        {/* The place of the whole number: nothing moves while it counts up. */}
                        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                            {format(ending.score)}
                        </span>
                        <CountUp value={ending.score} className="col-start-1 row-start-1" />
                    </p>
                </header>
                <Outcome outcome={outcome} score={ending.score} />
                <div className="sticky bottom-0 grid flex-none grid-cols-[1.4fr_1fr] gap-2.5 bg-white pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5">
                    <Button autoFocus onClick={onReplay} className="min-h-[52px] rounded-2xl">
                        {t('playAgain')}
                    </Button>
                    <Button variant="secondary" onClick={onClose} className="min-h-[52px] rounded-2xl">
                        {t('arcadeClose')}
                    </Button>
                </div>
            </div>
        </div>
    );
}
