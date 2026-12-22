'use client';

import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import { Button } from '@/features/espace-games/components/Button';
import { Card } from '@/features/espace-games/components/Card';
import { Spinner } from '@/features/espace-games/components/Spinner';
import { useArcadeStats, useRankings, useWaitingGames } from '@/features/espace-games/hooks/useArcade';
import { useArcadePlay } from '@/features/espace-games/hooks/useArcadePlay';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import { getArcadeGame, type ArcadeGameId } from '@/features/espace-games/lib/arcade/games';
import type { MessageKey } from '@/features/espace-games/lib/i18n';
import { Routes } from '@/lib/routes';
import { ArcadeArt, GROUNDS } from './ArcadeArt';
import { ArcadeStage } from './ArcadeStage';
import { EndSheet } from './EndSheet';
import { OralGame } from './OralGame';
import { RankProgress } from './Rank';
import { RankingList, RankingTabs, type Period } from './Ranking';
import { TowerGame } from './TowerGame';

/** What counts in each ranking. */
const RULES: Record<Period, MessageKey> = {
    week: 'arcadeWeekRule',
    allTime: 'arcadeAllTimeRule',
};

function RankingCard({ game }: Readonly<{ game: ArcadeGameId }>) {
    const { t } = useTranslation();
    const { data: rankings, isError, refetch } = useRankings(game);

    return (
        <Card>
            <h2 className="ds-heading font-heading text-lg font-bold">{t('arcadeRanking')}</h2>
            <RankingTabs className="mt-3">
                {(period) => (
                    <>
                        <p className="text-sm text-gray-600">{t(RULES[period])}</p>
                        <div className="mt-3 flex min-h-28 flex-col">
                            {rankings ? (
                                <RankingList period={period} ranking={rankings[period]} className="-mx-1" />
                            ) : null}
                            {!rankings && isError ? (
                                <div className="flex flex-col items-start gap-3">
                                    <p className="text-gray-600">{t('arcadeRankingFailed')}</p>
                                    <Button variant="secondary" onClick={() => void refetch()}>
                                        {t('retry')}
                                    </Button>
                                </div>
                            ) : null}
                            {!rankings && !isError ? (
                                <span className="m-auto text-gray-500">
                                    <Spinner />
                                </span>
                            ) : null}
                        </div>
                    </>
                )}
            </RankingTabs>
        </Card>
    );
}

/** One ranked game: play, how it works, the student's rank and the rankings. */
export function ArcadePage({ game }: Readonly<{ game: ArcadeGameId }>) {
    const { t } = useTranslation();
    const { title, description, rules } = getArcadeGame(game);
    const stats = useArcadeStats().find((mine) => mine.game === game);
    const { play, open, restart, leave, onProgress, onDecided, onCounted, onEnd } = useArcadePlay(game);
    useWaitingGames();

    const run = play?.run;

    return (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
            <EspacePageHeader title={t(title)} subtitle={t(description)} backHref={Routes.Espace.games} />

            <div className="grid items-start gap-6 tablet:grid-cols-2 tablet:grid-rows-[auto_1fr]">
                <section
                    style={{ background: GROUNDS[game].card }}
                    className="overflow-hidden rounded-[28px] text-[#fff]"
                >
                    <ArcadeArt game={game} className="aspect-[8/5]" />
                    <div className="p-5">
                        <button
                            type="button"
                            onClick={open}
                            className="min-h-[52px] w-full cursor-pointer rounded-2xl bg-[#fff] px-6 font-bold text-[#1d2a5c] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#f4bf3f]"
                        >
                            {t('play')}
                        </button>
                    </div>
                </section>

                <div className="flex flex-col gap-6 tablet:row-span-2">
                    {stats ? (
                        <Card>
                            <RankProgress stats={stats} />
                            <p className="mt-4 text-sm text-gray-600">{t('arcadeOwnPoints')}</p>
                        </Card>
                    ) : null}
                    <RankingCard game={game} />
                </div>

                <Card>
                    <h2 className="ds-heading font-heading text-lg font-bold">{t('rulesTitle')}</h2>
                    <ul className="mt-3 flex list-disc flex-col gap-2 ps-5 text-gray-700">
                        {rules.map((rule) => (
                            <li key={rule}>{t(rule)}</li>
                        ))}
                    </ul>
                </Card>
            </div>

            {play ? (
                <ArcadeStage title={t(title)} ground={GROUNDS[game].stage} onLeave={leave}>
                    {run && game === 'BOOK_TOWER' ? (
                        <TowerGame
                            key={run.runId}
                            run={run}
                            best={stats?.best ?? 0}
                            onProgress={onProgress}
                            onDecided={onDecided}
                            onEnd={onEnd}
                            onLeave={leave}
                        />
                    ) : null}
                    {run?.oral ? (
                        <OralGame
                            key={run.runId}
                            run={{ ...run, oral: run.oral }}
                            onCounted={onCounted}
                            onEnd={onEnd}
                            onLeave={leave}
                        />
                    ) : null}

                    {play.phase === 'starting' ? (
                        <p
                            role="status"
                            className="absolute inset-0 z-20 flex items-center justify-center gap-3 bg-[#0a1030]/45 text-lg font-semibold"
                        >
                            <Spinner />
                            {t('arcadeStarting')}
                        </p>
                    ) : null}
                    {play.phase === 'failed' ? (
                        <div
                            role="alert"
                            className="absolute inset-0 z-20 grid place-items-center bg-[#0a1030]/45 p-4 text-gray-900"
                        >
                            <div className="flex w-full max-w-sm flex-col gap-4 rounded-[28px] bg-white p-5 text-center">
                                <p>{t('arcadeStartFailed')}</p>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <Button autoFocus onClick={restart}>
                                        {t('retry')}
                                    </Button>
                                    <Button variant="secondary" onClick={leave}>
                                        {t('arcadeClose')}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ) : null}
                    {play.phase === 'over' && play.ending ? (
                        <EndSheet ending={play.ending} outcome={play.outcome} onReplay={restart} onClose={leave} />
                    ) : null}
                </ArcadeStage>
            ) : null}
        </div>
    );
}
