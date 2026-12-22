'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { twMerge } from 'tailwind-merge';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { Tabs, panelId, tabId } from '@/features/espace-games/components/Tabs';
import { useTranslation } from '@/features/espace-games/hooks/useTranslation';
import type { Ranking, Rankings } from '@/features/espace-games/lib/arcade/api';
import type { MessageKey } from '@/features/espace-games/lib/i18n';

export type Period = keyof Rankings;

const PERIODS: readonly Period[] = ['week', 'allTime'];
const NAMES: Record<Period, MessageKey> = {
    week: 'arcadeWeek',
    allTime: 'arcadeAllTime',
};
const EMPTY: Record<Period, MessageKey> = {
    week: 'arcadeWeekEmpty',
    allTime: 'arcadeAllTimeEmpty',
};

/** The ranking of the week and the one of all time, one tab each. */
export function RankingTabs({
    isStacked = false,
    className,
    children,
}: Readonly<{
    /** Both take the same place and scroll inside it, so the tabs never move. */
    isStacked?: boolean;
    className?: string;
    children: (period: Period) => ReactNode;
}>) {
    const { t } = useTranslation();
    const id = useId();
    const [shown, setShown] = useState<Period>('week');

    return (
        <div className={twMerge('flex flex-col gap-3', className)}>
            <Tabs
                id={id}
                label={t('arcadeRanking')}
                tabs={PERIODS.map((period) => ({
                    value: period,
                    label: t(NAMES[period]),
                }))}
                value={shown}
                onChange={setShown}
                className="flex-none [&>button]:px-1"
            />
            <div className={isStacked ? 'grid min-h-9 grid-rows-[minmax(0,1fr)]' : undefined}>
                {PERIODS.map((period) => (
                    <div
                        key={period}
                        role="tabpanel"
                        id={panelId(id, period)}
                        aria-labelledby={tabId(id, period)}
                        hidden={!isStacked && period !== shown}
                        tabIndex={isStacked ? 0 : undefined}
                        className={twMerge(
                            isStacked && 'relative col-start-1 row-start-1 overflow-y-auto',
                            isStacked && period !== shown && 'invisible',
                        )}
                    >
                        {children(period)}
                    </div>
                ))}
            </div>
        </div>
    );
}

/** The ten best, then the student's own place when it is further down. */
export function RankingList({
    period,
    ranking,
    opensOnMe = false,
    className,
}: Readonly<{
    period: Period;
    ranking: Ranking;
    /** In a frame that scrolls: shows the student first. */
    opensOnMe?: boolean;
    className?: string;
}>) {
    const { t } = useTranslation();
    const format = useFormatPoints();
    const myRow = useRef<HTMLLIElement>(null);

    useEffect(() => {
        const row = myRow.current;
        const frame = row?.offsetParent;
        // Not scrollIntoView, which also moves everything around the list
        if (opensOnMe && row && frame) frame.scrollTop = row.offsetTop - (frame.clientHeight - row.offsetHeight) / 2;
    }, [opensOnMe]);

    if (ranking.entries.length === 0) return <p className="text-gray-600">{t(EMPTY[period])}</p>;
    return (
        <ol className={twMerge('flex flex-col', className)}>
            {ranking.entries.map(({ place, name, score, me }, i) => (
                <li
                    key={place}
                    ref={me ? myRow : undefined}
                    value={place}
                    className={twMerge(
                        'grid min-h-9 flex-none grid-cols-[2rem_1fr_auto] items-center rounded-xl px-3 text-[15px]',
                        me && 'bg-primary-500 font-bold text-white',
                        i > 0 && place > ranking.entries[i - 1].place + 1 && 'mt-3',
                    )}
                >
                    <span className={twMerge('tabular-nums', !me && 'text-gray-500')}>{place}</span>
                    <span className="truncate pe-3">{me ? t('arcadeYou') : <bdi>{name}</bdi>}</span>
                    <span className="tabular-nums">{format(score)}</span>
                </li>
            ))}
        </ol>
    );
}
