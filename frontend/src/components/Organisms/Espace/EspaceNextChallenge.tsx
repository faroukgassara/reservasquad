'use client';

import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import EspaceGlyph from '@/components/Organisms/Espace/EspaceGlyphs';
import { TRACK_TONE } from '@/components/Organisms/Espace/EspacePresenceRewards';
import { ProgressBar, ProgressRing } from '@/components/Organisms/Espace/EspaceProgress';
import {
    claimableCount,
    nearestChallenge,
    nextLockedTier,
    presenceTracks,
} from '@/components/Organisms/Espace/espacePresence';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import type { StudentPresenceSummary } from '@/lib/student-api';

const CHALLENGES_HREF = `${Routes.Espace.classement}?tab=challenges`;

/** Home card: the one reward closest to unlocking, plus where each track stands. */
export default function EspaceNextChallenge({ summary }: Readonly<{ summary: StudentPresenceSummary }>) {
    const t = useTranslations('espace');
    const tracks = presenceTracks(summary);
    const next = nearestChallenge(summary);
    const ready = claimableCount(summary);

    return (
        <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-5"
        >
            <Div className="flex items-center justify-between gap-3">
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {t('home.nextChallenge')}
                </Label>
                <Link
                    href={CHALLENGES_HREF}
                    className="-my-3 inline-flex min-h-11 items-center gap-0.5 rounded-md text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                    {t('home.seeChallenges')}
                    <Icon
                        name={IconComponentsEnum.chevronRight}
                        size={ESize.xs}
                        color="text-primary-600"
                        className="rtl:rotate-180"
                    />
                </Link>
            </Div>

            {next ? (
                <Div className="mt-4 flex items-center gap-4">
                    <ProgressRing
                        value={next.tier.progress}
                        max={next.tier.threshold}
                        barClassName={TRACK_TONE[next.track.track].ring}
                    >
                        <Label as="span" variant={EVariantLabel.h5} color="text-gray-900" className="tabular-nums leading-none">
                            {Math.min(next.tier.progress, next.tier.threshold)}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="tabular-nums">
                            / {next.tier.threshold}
                        </Label>
                    </ProgressRing>
                    <Div className="min-w-0">
                        <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                            {next.tier.label}
                        </Label>
                        <span className="mt-1.5 inline-flex rounded-full bg-accent-25 px-2.5 py-1 text-xs font-semibold text-accent-600 tabular-nums">
                            {t('presence.toGo', { count: next.remaining })}
                        </span>
                        {next.tier.reward ? (
                            <span className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-warning-800">
                                <Icon name={IconComponentsEnum.gift} size={ESize.xs} color="text-warning-800" />
                                <span className="min-w-0">{t('home.nextReward', { name: next.tier.reward.name })}</span>
                            </span>
                        ) : (
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-1.5 block">
                                {t(`presence.${next.track.titleKey}`)}
                            </Label>
                        )}
                    </Div>
                </Div>
            ) : (
                <Div className="mt-4 flex items-center gap-4">
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-success-50">
                        <Icon name={IconComponentsEnum.checkCircle} size={ESize.lg} color="text-success-600" />
                    </span>
                    <Div className="min-w-0">
                        <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                            {ready > 0 ? t('home.allReachedTitle') : t('home.allDoneTitle')}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                            {ready > 0 ? t('home.allReachedBody') : t('home.allDoneBody')}
                        </Label>
                    </Div>
                </Div>
            )}

            <ul className="mt-auto space-y-3.5 pt-6">
                {tracks.map((track) => {
                    const tone = TRACK_TONE[track.track];
                    const target = nextLockedTier(track);
                    const goal = target?.threshold ?? track.tiers[track.tiers.length - 1]?.threshold ?? 0;
                    const progress = target ? Math.min(target.progress, goal) : goal;
                    const readyHere = track.tiers.filter((tier) => tier.claimable && !tier.claimed).length;
                    return (
                        <li key={track.track} className="flex items-center gap-3">
                            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tone.tile}`}>
                                <EspaceGlyph name={track.glyph} className="size-[18px]" />
                            </span>
                            <Div className="min-w-0 flex-1">
                                <Div className="flex items-baseline justify-between gap-2">
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-gray-700"
                                        className="truncate"
                                    >
                                        {t(`presence.${track.titleKey}`)}
                                    </Label>
                                    <span className="flex shrink-0 items-center gap-2">
                                        {readyHere > 0 ? (
                                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 tabular-nums">
                                                <Icon
                                                    name={IconComponentsEnum.gift}
                                                    size={ESize.xs}
                                                    color="text-accent-600"
                                                />
                                                {readyHere}
                                            </span>
                                        ) : null}
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color="text-gray-500"
                                            className="tabular-nums"
                                        >
                                            {goal > 0 ? `${progress}/${goal}` : track.current}
                                        </Label>
                                    </span>
                                </Div>
                                <ProgressBar
                                    value={progress}
                                    max={Math.max(goal, 1)}
                                    barClassName={tone.bar}
                                    className="mt-1.5 h-1.5"
                                    label={t(`presence.${track.titleKey}`)}
                                />
                            </Div>
                        </li>
                    );
                })}
            </ul>
        </motion.section>
    );
}
