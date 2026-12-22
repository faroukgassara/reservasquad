'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { usePrefetchQuery, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import EspaceGlyph from '@/components/Organisms/Espace/EspaceGlyphs';
import EspaceInstallBanner, { useInstallBannerVisible } from '@/components/Organisms/Espace/EspaceInstallBanner';
import EspacePushPrompt from '@/components/Organisms/Espace/EspacePushPrompt';
import { GOOGLE_REVIEW_URL, saveReviewAnswer } from '@/lib/google-review';
import EspaceReviewPrompt from '@/components/Organisms/Espace/EspaceReviewPrompt';
import { EspaceYearEndGreeting } from '@/components/Organisms/Espace/EspaceYearEnd';
import EspaceNightCard from '@/components/Organisms/Espace/EspaceNightCard';
import EspaceNextChallenge from '@/components/Organisms/Espace/EspaceNextChallenge';
import EspacePassTicket from '@/components/Organisms/Espace/EspacePassTicket';
import EspaceRoomsHomeCard from '@/components/Organisms/Espace/EspaceRoomsHomeCard';
import EspaceMessagesLink from '@/components/Organisms/Espace/EspaceMessagesLink';
import EspaceStories from '@/components/Organisms/Espace/EspaceStories';
import EspaceWheelHomeCard from '@/components/Organisms/Espace/EspaceWheelHomeCard';
import EspaceOpeningHoursCard from '@/components/Organisms/Espace/EspaceOpeningHoursCard';
import { usePassClosing } from '@/components/Organisms/Espace/espacePasses';
import { CountUp } from '@/components/Organisms/Espace/EspaceProgress';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { claimableCount, rivalFor, shortName } from '@/components/Organisms/Espace/espacePresence';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { clearOfflinePass } from '@/lib/espace-device';
import { formatMoney, formatDateNumeric } from '@/lib/format';
import { Routes } from '@/lib/routes';
import { storiesQuery } from '@/lib/story-api';
import {
    fetchStudentCredit,
    fetchMyLeaderboardPlace,
    fetchStudentMe,
    fetchStudentPresence,
    fetchStudentReferral,
    STUDENT_CREDIT_QUERY_KEY,
} from '@/lib/student-api';

const EASE = [0.22, 1, 0.36, 1] as const;
const rewardsHref = (tab: 'challenges' | 'shop' | 'ranking') => `${Routes.Espace.classement}?tab=${tab}`;

function HomeSkeleton() {
    return (
        <Div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 motion-safe:animate-pulse" aria-busy>
            <Div className="h-9 w-52 rounded-lg bg-gray-100" />
            <Div className="grid gap-4 lg:grid-cols-12">
                <Div className="h-80 rounded-2xl bg-gray-100 lg:col-span-7" />
                <Div className="h-80 rounded-2xl bg-gray-100 lg:col-span-5" />
            </Div>
        </Div>
    );
}

function StatTile({
    href,
    icon,
    label,
    value,
    detail,
    detailTone = 'text-gray-500',
    delay,
}: Readonly<{
    href: string;
    icon: ReactNode;
    label: string;
    value: ReactNode;
    detail: string;
    detailTone?: 'text-gray-500' | 'text-accent-600' | 'text-success-700';
    delay: number;
}>) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay, ease: EASE }}
            className="h-full"
        >
            <Link
                href={href}
                className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary-100 hover:shadow-md"
            >
                <Div className="flex items-center justify-between gap-2">
                    {icon}
                    <span className="flex size-7 items-center justify-center rounded-full bg-gray-50 transition-colors group-hover:bg-primary-25">
                        <Icon
                            name={IconComponentsEnum.chevronRight}
                            size={ESize.xs}
                            color="text-gray-500"
                            className="rtl:rotate-180"
                        />
                    </span>
                </Div>
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-3 block">
                    {label}
                </Label>
                <Label as="p" variant={EVariantLabel.h4} color="text-gray-900" className="block tabular-nums">
                    {value}
                </Label>
                <Label variant={EVariantLabel.caption} color={detailTone} className="mt-0.5 block">
                    {detail}
                </Label>
            </Link>
        </motion.div>
    );
}

export default function EspaceHomePage() {
    const t = useTranslations('espace');
    const formatPoints = useFormatPoints();
    const { data, isLoading, refetch } = useQuery({
        queryKey: ['student-me'],
        queryFn: fetchStudentMe,
    });
    // Asked with the rest, not once the page is shown.
    usePrefetchQuery(storiesQuery);
    // Both are extras on this page: if either fails, its card simply does not show.
    const presenceQuery = useQuery({ queryKey: ['student-presence'], queryFn: fetchStudentPresence });
    // The rank shown at home is the points ranking, like the leaderboard's default tab.
    const boardQuery = useQuery({
        queryKey: ['student-leaderboard', 'mine'],
        queryFn: fetchMyLeaderboardPlace,
    });
    // Extras too: the referral figures come from the server, and credit shows only when there is some.
    const referralQuery = useQuery({ queryKey: ['student-referral'], queryFn: fetchStudentReferral });
    const creditQuery = useQuery({
        queryKey: STUDENT_CREDIT_QUERY_KEY,
        queryFn: fetchStudentCredit,
        staleTime: 5 * 60 * 1000,
    });
    const installVisible = useInstallBannerVisible();
    const [installDismissed, setInstallDismissed] = useState(false);

    usePassClosing(data?.subscription?.isActive ? data.subscription.closesAt : null, () => void refetch());

    // No usable pass any more: the offline copy must not outlive it.
    const passEnded = data ? !data.subscription?.isActive : false;
    useEffect(() => {
        if (passEnded) clearOfflinePass();
    }, [passEnded]);

    if (isLoading) return <HomeSkeleton />;

    // A failed background refresh keeps the card on screen: it is what the door needs.
    if (!data) {
        return (
            <Div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
                <h1 className="sr-only">{t('nav.home')}</h1>
                <ErrorState message={t('loadError')} onRetry={() => void refetch()} />
            </Div>
        );
    }

    const { profile, points, subscription, nextPass, canRenew, morningEnded } = data;
    const presence = presenceQuery.data?.enabled ? presenceQuery.data : null;
    const streak = presence?.currentStreak ?? 0;
    const ready = claimableCount(presence ?? undefined);
    const hasActivePass = Boolean(subscription?.isActive);
    const referral = referralQuery.data;
    const credit = creditQuery.data && creditQuery.data.credits.length > 0 ? creditQuery.data : null;
    const showInstall = installVisible && !installDismissed;
    const endLabel = subscription?.endDate ? formatDateNumeric(subscription.endDate) : '';

    const boardEntries = boardQuery.data?.entries ?? [];
    const rival = rivalFor(boardEntries, profile.clientId);
    // Same figure the leaderboard shows as "your position".
    const myEntry = boardEntries.find((entry) => entry.clientId === profile.clientId);
    // Off the visible board: fall back to the monthly rank from the profile. No points yet: no rank.
    const myPoints = myEntry?.value ?? points?.monthlyPoints ?? 0;
    const rank = myPoints > 0 ? (myEntry?.rank ?? points?.monthlyRank ?? null) : null;
    let rankDetail = rank ? t('home.rank', { rank }) : t('home.rankNone');
    let rankTone: 'text-gray-500' | 'text-accent-600' | 'text-success-700' = 'text-gray-500';
    if (!rank) {
        // No points yet: "tied with" someone else on zero would mean nothing.
    } else if (rival?.kind === 'chasing') {
        const name = shortName(rival.rival);
        rankDetail =
            rival.gap > 0
                ? t('classement.rivalGap', {
                      gap: t('classement.pointsValue', { value: formatPoints(rival.gap) }),
                      name,
                  })
                : t('classement.tiedWith', { name });
        rankTone = 'text-accent-600';
    } else if (rival?.kind === 'leading') {
        rankDetail = t('classement.leading');
        rankTone = 'text-success-700';
    }

    return (
        <Div className="mx-auto flex w-full max-w-6xl flex-col">
            <EspaceReviewPrompt />
            <EspaceYearEndGreeting />
            <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="flex flex-wrap items-end justify-between gap-3"
            >
                <Div className="min-w-0">
                    <Label as="h1" variant={EVariantLabel.h3} color="text-gray-900" className="block">
                        {t('home.greeting', { name: profile.firstName })}
                    </Label>
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                        {streak > 1 ? t('home.subtitleStreak', { count: streak }) : t('home.subtitle')}
                    </Label>
                </Div>
                <Div className="flex items-center gap-2">
                    {streak > 0 ? (
                        <Link
                            href={rewardsHref('challenges')}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent-25 py-1.5 pe-3.5 ps-2.5 text-sm font-semibold text-accent-600 tabular-nums transition-colors hover:bg-accent-50"
                        >
                            <EspaceGlyph name="flame" className="size-5" />
                            {t('home.streakChip', { count: streak })}
                        </Link>
                    ) : null}
                    <EspaceMessagesLink />
                </Div>
            </motion.div>

            {/* The pass first: it is what opens the door. Wide screens: today's hours, the Google review
                link and the rooms beside it, stories below. Phone: stories right after the pass. */}
            <Div className="mt-5 grid gap-4 lg:grid-cols-12 lg:gap-5">
                <Div className="min-w-0 lg:col-span-7">
                    {hasActivePass && subscription ? (
                        <EspacePassTicket
                            profile={profile}
                            subscription={subscription}
                            nextPass={nextPass}
                            canRenew={canRenew}
                        />
                    ) : (
                        <motion.section
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.35, delay: 0.04, ease: EASE }}
                            className="flex h-full flex-col items-start justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-white px-5 py-8 tablet:px-8"
                        >
                            <span className="flex size-12 items-center justify-center rounded-xl bg-primary-25">
                                <Icon name={IconComponentsEnum.lock} size={ESize.md} color="text-primary-500" />
                            </span>
                            <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="mt-4 block">
                                {morningEnded
                                    ? t('enter.jourEndedTitle')
                                    : subscription?.isExpired
                                      ? t('home.expiredTitle')
                                      : t('home.noPassTitle')}
                            </Label>
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color="text-gray-500"
                                className="mt-1 block max-w-md"
                            >
                                {morningEnded
                                    ? t('enter.jourEndedBody')
                                    : subscription?.isExpired
                                      ? t('home.expiredBody', { date: endLabel })
                                      : t('home.noPassBody')}
                            </Label>
                            {subscription?.isExpired && !morningEnded ? (
                                <Label variant={EVariantLabel.caption} color="text-gray-400" className="mt-3 block">
                                    {t('home.lastPlan', { name: subscription.productName })}
                                </Label>
                            ) : null}
                            {morningEnded ? (
                                <Div className="mt-5 w-full max-w-md">
                                    <EspaceNightCard />
                                </Div>
                            ) : (
                            <Link
                                href={Routes.Espace.enter}
                                className="ds-btn mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
                            >
                                {t('home.openEnter')}
                                <Icon
                                    name={IconComponentsEnum.chevronRight}
                                    size={ESize.xs}
                                    color="text-white"
                                    className="rtl:rotate-180"
                                />
                            </Link>
                            )}
                        </motion.section>
                    )}
                </Div>

                <Div className="min-w-0 empty:hidden lg:order-last lg:col-span-12">
                    <EspaceStories firstName={profile.firstName} lastName={profile.lastName} imageUrl={profile.imageUrl ?? null} />
                </Div>

                <Div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
                    <EspaceOpeningHoursCard />
                    <a
                        href={GOOGLE_REVIEW_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void saveReviewAnswer('opened')}
                        id="espace-home-review"
                        className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50">
                            <Icon name={IconComponentsEnum.star} size={ESize.sm} color="text-primary-600" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                                {t('reviewPrompt.homeTitle')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                {t('reviewPrompt.homeBody')}
                            </Label>
                        </span>
                        <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-400" className="rtl:rotate-180" />
                    </a>
                    <EspaceRoomsHomeCard />
                    <EspaceInstallBanner visible={showInstall} onDismiss={() => setInstallDismissed(true)} />
                </Div>
            </Div>

            <Div className="mt-4 grid gap-4 tablet:grid-cols-12 lg:mt-5 lg:gap-5">
                <Div className="flex flex-col gap-4 empty:hidden tablet:col-span-12">
                    {ready > 0 ? (
                        <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.35, delay: 0.02, ease: EASE }}
                        >
                            <Link
                                href={rewardsHref('challenges')}
                                className="espace-sheen relative flex items-center gap-3 overflow-hidden rounded-2xl bg-accent-500 px-4 py-3.5 transition-colors hover:bg-accent-600 tablet:px-5"
                            >
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-black/15">
                                    <Icon name={IconComponentsEnum.gift} size={ESize.md} color="text-white" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-base font-semibold text-white">
                                        {t('home.claimBannerTitle', { count: ready })}
                                    </span>
                                    <span className="block text-xs text-white opacity-85">{t('home.claimBannerBody')}</span>
                                </span>
                                <span className="hidden shrink-0 items-center gap-1 rounded-full bg-black/20 py-1.5 pe-2.5 ps-3.5 text-sm font-semibold text-white tablet:inline-flex">
                                    {t('home.claimBannerAction')}
                                    <Icon
                                        name={IconComponentsEnum.chevronRight}
                                        size={ESize.xs}
                                        color="text-white"
                                        className="rtl:rotate-180"
                                    />
                                </span>
                                <Icon
                                    name={IconComponentsEnum.chevronRight}
                                    size={ESize.sm}
                                    color="text-white"
                                    className="shrink-0 tablet:hidden rtl:rotate-180"
                                />
                            </Link>
                        </motion.div>
                    ) : null}
                    <EspaceWheelHomeCard />
                    {/* One invitation at a time: notifications wait for the install banner. */}
                    {!installVisible ? <EspacePushPrompt /> : null}
                </Div>

                {presence ? (
                    <Div className="tablet:col-span-7">
                        <EspaceNextChallenge summary={presence} />
                    </Div>
                ) : null}

                <Div
                    className={`grid grid-cols-2 gap-4 lg:gap-5 ${
                        presence
                            ? 'tablet:col-span-5 tablet:grid-cols-1 lg:grid-cols-2'
                            : 'tablet:col-span-12'
                    }`}
                >
                    <StatTile
                        href={rewardsHref('shop')}
                        delay={0.14}
                        icon={
                            <span className="flex size-10 items-center justify-center rounded-xl bg-(--espace-gold)/20">
                                <EspaceGlyph name="coin" className="size-6 text-(--espace-gold)" />
                            </span>
                        }
                        label={t('home.pointsLabel')}
                        value={<CountUp value={points.balance} />}
                        detail={
                            points.monthlyPoints > 0
                                ? t('home.monthGain', { count: formatPoints(points.monthlyPoints) })
                                : t('home.spendPoints')
                        }
                        detailTone={points.monthlyPoints > 0 ? 'text-success-700' : 'text-gray-500'}
                    />
                    <StatTile
                        href={rewardsHref('ranking')}
                        delay={0.18}
                        icon={
                            <span className="flex size-10 items-center justify-center rounded-xl bg-primary-25 text-primary-500">
                                <EspaceGlyph name="trophy" className="size-6" />
                            </span>
                        }
                        label={t('home.rankLabel')}
                        value={rank ? `#${rank}` : '—'}
                        detail={rankDetail}
                        detailTone={rankTone}
                    />
                </Div>

                {/* One card for the rest: three separate ones made the page much longer on a phone. */}
                <Div className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 bg-white tablet:col-span-12">
                    {credit ? (
                        <Link
                            href={Routes.Espace.credit}
                            id="espace-home-credit"
                            className="flex items-center gap-3 p-4 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
                        >
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-25">
                                <Icon name={IconComponentsEnum.wallet} size={ESize.sm} color="text-primary-600" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                                    {t('credit.title')}
                                </Label>
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {t('credit.remaining')}
                                </Label>
                            </span>
                            <span
                                className={`text-sm font-bold tabular-nums ${credit.remaining > 0 ? 'text-danger-600' : 'text-success-700'}`}
                            >
                                {formatMoney(credit.remaining)}
                            </span>
                            <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-400" className="rtl:rotate-180" />
                        </Link>
                    ) : null}

                    <Link
                        href={Routes.Espace.parrainage}
                        id="espace-home-referral"
                        className="flex items-center gap-3 p-4 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-50">
                            <Icon name={IconComponentsEnum.gift} size={ESize.sm} color="text-success-700" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                                {t('referral.homeTitle')}
                            </Label>
                            {referral ? (
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {t('referral.homeBody', { points: referral.rewardPoints, limit: referral.inviteLimit })}
                                </Label>
                            ) : null}
                        </span>
                        <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-400" className="rtl:rotate-180" />
                    </Link>

                    <Link
                        href={Routes.Espace.signaler}
                        id="espace-home-report"
                        className="flex items-center gap-3 p-4 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-50">
                            <Icon name={IconComponentsEnum.message} size={ESize.sm} color="text-danger-600" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                                {t('feedback.homeTitle')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                {t('feedback.homeBody')}
                            </Label>
                        </span>
                        <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-400" className="rtl:rotate-180" />
                    </Link>
                </Div>
            </Div>
        </Div>
    );
}
