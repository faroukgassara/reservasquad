'use client';

import { useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import EspaceGlyph, { type EspaceGlyphName } from '@/components/Organisms/Espace/EspaceGlyphs';
import EspaceLeaderboard from '@/components/Organisms/Espace/EspaceLeaderboard';
import EspacePointsHistory from '@/components/Organisms/Espace/EspacePointsHistory';
import EspacePresenceRewards from '@/components/Organisms/Espace/EspacePresenceRewards';
import { CountUp } from '@/components/Organisms/Espace/EspaceProgress';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import EspaceRewardShop from '@/components/Organisms/Espace/EspaceRewardShop';
import { claimableCount } from '@/components/Organisms/Espace/espacePresence';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { fetchStudentMe, fetchStudentPresence } from '@/lib/student-api';

type MainTab = 'challenges' | 'shop' | 'ranking' | 'history';

const TAB_ORDER: MainTab[] = ['challenges', 'shop', 'ranking', 'history'];

function parseTab(value: string | null): MainTab {
    return TAB_ORDER.includes(value as MainTab) ? (value as MainTab) : 'challenges';
}

function HeroStat({
    glyph,
    value,
    label,
    tone,
}: Readonly<{ glyph: EspaceGlyphName; value: number; label: string; tone: string }>) {
    return (
        // Label under the figure, not beside it: three of these share a phone's width.
        <Div className="min-w-0 rounded-xl bg-black/15 px-3 py-2.5">
            <Div className="flex items-center gap-1.5">
                <EspaceGlyph name={glyph} className={`size-5 ${tone}`} />
                <Label as="span" variant={EVariantLabel.h6} color="text-white" className="tabular-nums">
                    {value}
                </Label>
            </Div>
            <Label variant={EVariantLabel.caption} color="text-primary-100" className="block truncate">
                {label}
            </Label>
        </Div>
    );
}

export default function EspaceClassementPage() {
    const t = useTranslations('espace');
    const formatPoints = useFormatPoints();
    const searchParams = useSearchParams();
    const [mainTab, setMainTab] = useState<MainTab>(() => parseTab(searchParams.get('tab')));

    const meQuery = useQuery({ queryKey: ['student-me'], queryFn: fetchStudentMe });
    const presenceQuery = useQuery({ queryKey: ['student-presence'], queryFn: fetchStudentPresence });

    const points = meQuery.data?.points;
    const presence = presenceQuery.data;
    const presenceOff = presence?.enabled === false;
    const ready = claimableCount(presence);

    // Challenges only exist when the attendance programme is switched on.
    const tabs = TAB_ORDER.filter((tab) => tab !== 'challenges' || !presenceOff);
    const activeTab = tabs.includes(mainTab) ? mainTab : tabs[0];

    const tabMeta: Record<MainTab, { label: string; glyph?: EspaceGlyphName; icon?: IconComponentsEnum }> = {
        challenges: { label: t('classement.tabs.challenges'), glyph: 'target' },
        shop: { label: t('classement.tabs.shop'), icon: IconComponentsEnum.gift },
        ranking: { label: t('classement.tabs.ranking'), glyph: 'trophy' },
        history: { label: t('classement.tabs.history'), icon: IconComponentsEnum.clock },
    };

    const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
        const forward = (event.key === 'ArrowRight') !== rtl;
        const index = tabs.indexOf(activeTab);
        const next = tabs[(index + (forward ? 1 : -1) + tabs.length) % tabs.length];
        setMainTab(next);
        document.getElementById(`espace-tab-${next}`)?.focus();
    };

    return (
        <Div className="mx-auto flex w-full max-w-6xl flex-col">
            {/* The phone header already shows the title. */}
            <Label as="h1" variant={EVariantLabel.h3} color="text-gray-900" className="sr-only laptop:not-sr-only laptop:mb-5 laptop:block">
                {t('classement.title')}
            </Label>
            <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="relative overflow-hidden rounded-2xl bg-primary-500 px-5 pb-5 pt-6 tablet:px-8 tablet:pb-7 tablet:pt-7"
            >
                <span
                    aria-hidden
                    className="pointer-events-none absolute -end-20 -top-24 size-64 rounded-full border-[12px] border-accent-500/15"
                />
                <span
                    aria-hidden
                    className="pointer-events-none absolute -bottom-36 end-1/4 size-56 rounded-full bg-primary-400/25"
                />

                {points?.monthlyRank ? (
                    <span className="ds-bookmark absolute end-5 top-0 flex h-[4.5rem] w-12 flex-col items-center bg-accent-500 pt-2 tablet:end-8">
                        <EspaceGlyph name="trophy" className="size-4 text-white" />
                        <Label variant={EVariantLabel.bodySmall} color="text-white" className="tabular-nums">
                            {`#${points.monthlyRank}`}
                        </Label>
                    </span>
                ) : null}

                <Div className="relative">
                    <Label variant={EVariantLabel.caption} color="text-primary-100" className="block">
                        {t('classement.pointsBalanceLabel')}
                    </Label>
                    <Div className="mt-1 flex items-baseline gap-2">
                        <Label as="p" variant={EVariantLabel.h2} color="text-white">
                            {points ? <CountUp value={points.balance} /> : '—'}
                        </Label>
                        <span className="text-lg font-semibold text-(--espace-gold)">{t('classement.pointsUnit')}</span>
                    </Div>
                    <Label variant={EVariantLabel.bodySmall} color="text-primary-100" className="mt-1 block pe-14">
                        {points && points.monthlyPoints > 0
                            ? t('classement.heroMonthGain', { count: formatPoints(points.monthlyPoints) })
                            : t('classement.heroHint')}
                    </Label>
                </Div>

                {presence?.enabled ? (
                    <Div className="relative mt-5 grid grid-cols-3 gap-2 tablet:max-w-xl tablet:gap-3">
                        <HeroStat
                            glyph="flame"
                            value={presence.currentStreak}
                            label={t('presence.streak')}
                            tone="text-accent-400"
                        />
                        <HeroStat
                            glyph="calendar"
                            value={presence.monthlyDays}
                            label={t('presence.monthlyDays')}
                            tone="text-(--espace-gold)"
                        />
                        <HeroStat
                            glyph="stamp"
                            value={presence.totalDays}
                            label={t('presence.totalDays')}
                            tone="text-primary-100"
                        />
                    </Div>
                ) : null}
            </motion.section>

            <Div
                role="tablist"
                aria-label={t('classement.title')}
                // A segmented control with equal columns: every tab is on screen, none to scroll to.
                className="mt-4 grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-white p-1 ring-1 ring-gray-200 laptop:mt-5"
            >
                {tabs.map((tab) => {
                    const active = tab === activeTab;
                    const meta = tabMeta[tab];
                    return (
                        <button
                            key={tab}
                            id={`espace-tab-${tab}`}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-controls="espace-tabpanel"
                            tabIndex={active ? 0 : -1}
                            onClick={() => setMainTab(tab)}
                            onKeyDown={onTabKeyDown}
                            className={`relative flex min-h-12 min-w-0 cursor-pointer items-center justify-center rounded-xl px-0.5 py-1.5 text-xs font-semibold transition-colors tablet:px-3 tablet:text-sm ${
                                active ? 'text-white' : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                            }`}
                        >
                            {active ? (
                                <motion.span
                                    layoutId="espace-rewards-tab"
                                    className="absolute inset-0 rounded-xl bg-primary-500"
                                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                                />
                            ) : null}
                            <span className="relative flex min-w-0 max-w-full flex-col items-center gap-1 tablet:flex-row tablet:gap-2">
                                {meta.glyph ? (
                                    <EspaceGlyph name={meta.glyph} className="size-[18px]" />
                                ) : meta.icon ? (
                                    <Icon
                                        name={meta.icon}
                                        size={ESize.sm}
                                        color={active ? 'text-white' : 'text-gray-700'}
                                    />
                                ) : null}
                                <span className="max-w-full truncate">{meta.label}</span>
                                {tab === 'challenges' && ready > 0 ? (
                                    <span className="absolute -top-1 end-0 flex min-w-5 items-center justify-center rounded-full bg-accent-500 px-1.5 text-xs font-bold leading-5 text-white tabular-nums tablet:static">
                                        {ready}
                                    </span>
                                ) : null}
                            </span>
                        </button>
                    );
                })}
            </Div>

            <Div
                id="espace-tabpanel"
                role="tabpanel"
                aria-labelledby={`espace-tab-${activeTab}`}
                className={
                    activeTab === 'challenges'
                        ? 'mt-4'
                        : 'mt-4 rounded-2xl border border-gray-200 bg-white p-4 tablet:p-6 laptop:p-7'
                }
            >
                {activeTab === 'challenges' ? <EspacePresenceRewards /> : null}
                {activeTab === 'shop' ? <EspaceRewardShop fallbackBalance={points?.balance ?? 0} /> : null}
                {activeTab === 'ranking' ? (
                    <EspaceLeaderboard
                        meClientId={meQuery.data?.profile.clientId}
                        fallbackRank={points?.monthlyRank ?? null}
                        fallbackPoints={points?.monthlyPoints ?? 0}
                    />
                ) : null}
                {activeTab === 'history' ? <EspacePointsHistory /> : null}
            </Div>
        </Div>
    );
}
