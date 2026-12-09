'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import EspaceGlyph from '@/components/Organisms/Espace/EspaceGlyphs';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { rivalFor, shortName } from '@/components/Organisms/Espace/espacePresence';
import { EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { fetchStudentLeaderboard, type StudentLeaderboardEntry } from '@/lib/student-api';

type RankMode = 'hours' | 'purchases';

const EASE = [0.22, 1, 0.36, 1] as const;

const PODIUM = {
    1: { height: 'h-28', medal: 'bg-(--espace-gold)', plinth: 'bg-primary-500', number: 'text-white' },
    2: { height: 'h-20', medal: 'bg-(--espace-silver)', plinth: 'bg-primary-50', number: 'text-primary-700' },
    3: { height: 'h-14', medal: 'bg-(--espace-bronze)', plinth: 'bg-primary-25', number: 'text-primary-700' },
} as const;


function EmptyNotice({
    icon,
    title,
    body,
}: Readonly<{ icon: IconComponentsEnum; title?: string; body: string }>) {
    return (
        <Div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary-25">
                <Icon name={icon} size={ESize.lg} color="text-primary-500" />
            </span>
            {title ? (
                <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="mt-4 block">
                    {title}
                </Label>
            ) : null}
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block max-w-64">
                {body}
            </Label>
        </Div>
    );
}

function Podium({
    entries,
    meClientId,
    formatValue,
}: Readonly<{
    entries: StudentLeaderboardEntry[];
    meClientId?: string;
    formatValue: (entry: StudentLeaderboardEntry) => string;
}>) {
    const t = useTranslations('espace.classement');
    const slots = [
        { entry: entries[1], place: 2 as const },
        { entry: entries[0], place: 1 as const },
        { entry: entries[2], place: 3 as const },
    ];

    return (
        <ol className="mx-auto flex max-w-xl items-end gap-2 tablet:gap-3" aria-label={t('podiumLabel')}>
            {slots.map(({ entry, place }, index) => {
                const style = PODIUM[place];
                const isMe = Boolean(entry) && entry?.clientId === meClientId;
                return (
                    <li key={place} className="flex min-w-0 flex-1 flex-col items-center">
                        {entry ? (
                            <>
                                {place === 1 ? (
                                    <motion.span
                                        initial={{ opacity: 0, y: 6, rotate: -12 }}
                                        animate={{ opacity: 1, y: 0, rotate: 0 }}
                                        transition={{ delay: 0.45, type: 'spring', stiffness: 300, damping: 14 }}
                                        className="mb-1"
                                    >
                                        <EspaceGlyph name="crown" className="size-7 text-(--espace-gold)" />
                                    </motion.span>
                                ) : null}
                                <span className="relative">
                                    <EspaceAvatar
                                        firstName={entry.firstName}
                                        lastName={entry.lastName}
                                        tone={isMe ? 'navy' : 'soft'}
                                        size={place === 1 ? 'lg' : 'md'}
                                        className={
                                            place === 1
                                                ? 'ring-[3px] ring-(--espace-gold) ring-offset-2 ring-offset-white'
                                                : ''
                                        }
                                    />
                                    <span
                                        className={`absolute start-1/2 flex -translate-x-1/2 items-center justify-center rounded-full font-bold text-primary-900 ring-2 ring-white rtl:translate-x-1/2 ${
                                            place === 1 ? '-bottom-2 size-6 text-xs' : '-bottom-3 size-5 text-[11px]'
                                        } ${style.medal}`}
                                    >
                                        {place}
                                    </span>
                                </span>
                                <Label
                                    variant={EVariantLabel.caption}
                                    color="text-gray-900"
                                    className="mt-4 max-w-full truncate"
                                >
                                    {isMe ? t('youTag') : shortName(entry)}
                                </Label>
                                <Label
                                    variant={EVariantLabel.caption}
                                    color="text-gray-500"
                                    className="mb-2 max-w-full truncate tabular-nums"
                                >
                                    {formatValue(entry)}
                                </Label>
                            </>
                        ) : (
                            <Div className="h-24" />
                        )}
                        <motion.div
                            initial={{ scaleY: 0 }}
                            animate={{ scaleY: 1 }}
                            transition={{ duration: 0.5, delay: 0.08 * index, ease: EASE }}
                            className={`flex w-full origin-bottom items-start justify-center rounded-t-xl pt-2.5 ${style.height} ${style.plinth}`}
                        >
                            <Label as="span" variant={EVariantLabel.h5} color={style.number} className="tabular-nums">
                                {place}
                            </Label>
                        </motion.div>
                    </li>
                );
            })}
        </ol>
    );
}

export default function EspaceLeaderboard({
    meClientId,
    fallbackRank,
    fallbackPoints,
}: Readonly<{ meClientId?: string; fallbackRank: number | null; fallbackPoints: number }>) {
    const t = useTranslations('espace');
    const formatPoints = useFormatPoints();
    // Opens on the points ranking; attendance stays one tap away.
    const [rankMode, setRankMode] = useState<RankMode>('purchases');

    const boardQuery = useQuery({
        queryKey: ['student-leaderboard', rankMode],
        queryFn: () => fetchStudentLeaderboard(rankMode),
    });

    const entries = boardQuery.data?.entries ?? [];
    const top = entries.slice(0, 10);
    const podium = top.filter((entry) => entry.value > 0).slice(0, 3);
    const podiumIds = new Set(podium.map((entry) => entry.clientId));
    const rest = top.filter((entry) => !podiumIds.has(entry.clientId));

    const formatValue = (entry: Pick<StudentLeaderboardEntry, 'unit' | 'value'>) =>
        entry.unit === 'pts'
            ? t('classement.pointsValue', { value: formatPoints(entry.value) })
            : t('classement.daysValue', { value: entry.value });
    const unit = rankMode === 'hours' ? ('days' as const) : ('pts' as const);

    const meEntry = entries.find((entry) => entry.clientId === meClientId);
    const myRank = meEntry?.rank ?? (rankMode === 'purchases' ? fallbackRank : null);
    const myValue = meEntry?.value ?? (rankMode === 'purchases' ? fallbackPoints : 0);
    const rival = rivalFor(entries, meClientId);

    let rivalLine: string | null = null;
    if (rival?.kind === 'chasing') {
        const name = shortName(rival.rival);
        // Same score, ranked above only by name order: "0 d behind" would read as a bug.
        rivalLine =
            rival.gap > 0
                ? t('classement.rivalGap', { gap: formatValue({ unit, value: rival.gap }), name })
                : t('classement.tiedWith', { name });
    } else if (rival?.kind === 'leading') {
        rivalLine =
            rival.rival && rival.gap > 0
                ? t('classement.leadingBy', {
                      gap: formatValue({ unit, value: rival.gap }),
                      name: shortName(rival.rival),
                  })
                : t('classement.leading');
    }

    const renderBoard = () => {
        if (boardQuery.isLoading) {
            return (
                <Div className="flex justify-center py-12">
                    <Spinner size={ESize.lg} color="text-primary-500" />
                </Div>
            );
        }
        if (boardQuery.error) {
            return (
                <Div className="flex flex-col items-center gap-3 py-10">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                        {t('loadError')}
                    </Label>
                    <Button
                        id="espace-classement-retry"
                        type={EButtonType.secondary}
                        text={t('retry')}
                        onClick={() => void boardQuery.refetch()}
                    />
                </Div>
            );
        }
        if (boardQuery.data?.available === false) {
            return (
                <EmptyNotice
                    icon={IconComponentsEnum.clock}
                    title={t('classement.hoursSoonTitle')}
                    body={t('classement.hoursSoonBody')}
                />
            );
        }
        if (entries.length === 0) {
            return (
                <EmptyNotice
                    icon={rankMode === 'hours' ? IconComponentsEnum.clock : IconComponentsEnum.star}
                    body={rankMode === 'hours' ? t('classement.emptyHours') : t('classement.emptyPurchases')}
                />
            );
        }

        return (
            <>
                {myRank !== null ? (
                    <Div className="relative mb-7 flex items-center gap-4 overflow-hidden rounded-2xl bg-primary-500 px-4 py-3.5 tablet:px-5">
                        <Div className="shrink-0 text-center">
                            <Label variant={EVariantLabel.caption} color="text-primary-100" className="block">
                                {t('classement.yourPosition')}
                            </Label>
                            <Label as="p" variant={EVariantLabel.h4} color="text-white" className="block tabular-nums">
                                {`#${myRank}`}
                            </Label>
                        </Div>
                        <span aria-hidden className="h-10 w-px shrink-0 bg-white/20" />
                        <Div className="min-w-0 flex-1">
                            <Label variant={EVariantLabel.bodySmall} color="text-white" className="block tabular-nums">
                                {formatValue({ unit, value: myValue })}
                            </Label>
                            {rivalLine ? (
                                <span className="mt-0.5 flex items-start gap-1.5 text-xs font-medium text-(--espace-gold)">
                                    <EspaceGlyph name="target" className="size-4" />
                                    <span className="min-w-0">{rivalLine}</span>
                                </span>
                            ) : null}
                        </Div>
                        <EspaceGlyph name="trophy" className="hidden size-9 shrink-0 text-white/25 tablet:block" />
                    </Div>
                ) : null}

                {podium.length > 0 ? (
                    <Podium entries={podium} meClientId={meClientId} formatValue={formatValue} />
                ) : null}

                {rest.length > 0 ? (
                    <ul
                        className={`space-y-1 ${podium.length > 0 ? 'mt-6' : ''}`}
                        aria-label={t('classement.fullListLabel')}
                    >
                        {rest.map((entry) => {
                            const isMe = entry.clientId === meClientId;
                            return (
                                <li
                                    key={entry.clientId}
                                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
                                        isMe ? 'bg-primary-500' : 'odd:bg-gray-25'
                                    }`}
                                >
                                    <Label
                                        variant={EVariantLabel.bodySmall}
                                        color={isMe ? 'text-white' : 'text-gray-500'}
                                        className="w-7 text-center tabular-nums"
                                    >
                                        {entry.rank}
                                    </Label>
                                    <EspaceAvatar
                                        firstName={entry.firstName}
                                        lastName={entry.lastName}
                                        tone={isMe ? 'light' : 'soft'}
                                        size="sm"
                                    />
                                    <Label
                                        variant={EVariantLabel.bodySmall}
                                        color={isMe ? 'text-white' : 'text-gray-900'}
                                        className="min-w-0 flex-1 truncate"
                                    >
                                        {shortName(entry)}
                                    </Label>
                                    {isMe ? (
                                        <span className="shrink-0 rounded-full bg-accent-500 px-2 py-0.5 text-xs font-semibold text-white">
                                            {t('classement.youTag')}
                                        </span>
                                    ) : null}
                                    <Label
                                        variant={EVariantLabel.bodySmall}
                                        color={isMe ? 'text-white' : 'text-gray-700'}
                                        className="shrink-0 tabular-nums"
                                    >
                                        {formatValue(entry)}
                                    </Label>
                                </li>
                            );
                        })}
                    </ul>
                ) : null}
            </>
        );
    };

    return (
        <>
            <Tabs
                variant="pills"
                value={rankMode}
                onChange={(value) => setRankMode(value as RankMode)}
                className="mb-5 flex w-full tablet:inline-flex tablet:w-auto"
                options={[
                    { value: 'purchases', label: t('classement.modePurchases') },
                    { value: 'hours', label: t('classement.modeHours') },
                ]}
            />
            {renderBoard()}
        </>
    );
}
