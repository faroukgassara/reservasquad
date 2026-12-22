'use client';

import { useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import EspaceCelebration from '@/components/Organisms/Espace/EspaceCelebration';
import EspaceGlyph from '@/components/Organisms/Espace/EspaceGlyphs';
import { ProgressBar } from '@/components/Organisms/Espace/EspaceProgress';
import {
    nextLockedTier,
    presenceTracks,
    type PresenceTrack,
    type PresenceTrackView,
} from '@/components/Organisms/Espace/espacePresence';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { getMediaUrl } from '@/lib/media-url';
import { formatMoney } from '@/lib/format';
import { claimStudentPresenceReward, fetchStudentPresence, type PresenceRewardTierView } from '@/lib/student-api';
import type { ELabelColor } from '@/theme/labelColors';

/** Each track keeps one colour everywhere it appears (home, hero, challenge cards). */
export const TRACK_TONE: Record<
    PresenceTrack,
    { tile: string; bar: string; ring: string; value: ELabelColor; rail: string }
> = {
    STREAK: {
        tile: 'bg-accent-25 text-accent-600',
        bar: 'bg-accent-500',
        ring: 'text-accent-500',
        value: 'text-accent-600',
        rail: 'bg-accent-200',
    },
    MONTHLY: {
        tile: 'bg-warning-50 text-warning-700',
        bar: 'bg-warning-500',
        ring: 'text-warning-500',
        value: 'text-warning-700',
        rail: 'bg-warning-200',
    },
    STAMP: {
        tile: 'bg-primary-25 text-primary-500',
        bar: 'bg-primary-400',
        ring: 'text-primary-400',
        value: 'text-primary-500',
        rail: 'bg-primary-100',
    },
};

/** What the student walks away with at this tier: the admin's tier label alone does not say. */
export function TierPrize({ tier, dimmed = false }: Readonly<{ tier: PresenceRewardTierView; dimmed?: boolean }>) {
    const t = useTranslations('espace');
    const reward = tier.reward;
    if (!reward) return null;

    const image = getMediaUrl(reward.imageUrl);
    const isPass = tier.rewardKind === 'pass';
    const duration =
        isPass && reward.duration && reward.unit
            ? t('passes.duration', {
                  count: reward.duration,
                  unit: t(`passes.unit${reward.unit}`),
              })
            : null;

    return (
        <span
            className={`mt-2 flex items-center gap-2.5 rounded-xl bg-(--espace-gold)/12 px-2.5 py-2 ring-1 ring-(--espace-gold)/45 ${
                dimmed ? 'opacity-60' : ''
            }`}
        >
            <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-(--espace-gold)/25">
                {image ? (
                    <Image src={image} alt="" fill sizes="36px" className="object-cover" unoptimized />
                ) : (
                    <Icon
                        name={isPass ? IconComponentsEnum.calendar : IconComponentsEnum.gift}
                        size={ESize.sm}
                        color="text-warning-800"
                    />
                )}
            </span>
            <span className="min-w-0">
                <Label variant={EVariantLabel.caption} color="text-warning-800" className="block">
                    {t('presence.prizeLabel')}
                </Label>
                <span className="block text-sm font-semibold text-gray-900">{reward.name}</span>
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block tabular-nums">
                    {t('presence.prizeFree', { price: formatMoney(reward.price) })}
                    {duration ? ` · ${duration}` : ''}
                </Label>
            </span>
        </span>
    );
}

function StampCard({ current, total, cardIndex }: Readonly<{ current: number; total: number; cardIndex: number }>) {
    const t = useTranslations('espace.presence');
    const size = Math.max(total, 1);

    return (
        <>
            {cardIndex > 0 ? (
                <Label variant={EVariantLabel.caption} color="text-primary-500" className="mt-4 block">
                    {t('cardNumber', { number: cardIndex + 1 })}
                </Label>
            ) : null}
            <Div
                role="img"
                aria-label={t('stampSlots', {
                    current: Math.min(current, size),
                    total: size,
                })}
                className={`${cardIndex > 0 ? 'mt-1.5' : 'mt-4'} flex flex-wrap gap-2 rounded-xl border border-dashed border-primary-100 bg-primary-10 p-3`}
            >
                {Array.from({ length: size }, (_, index) => {
                    const filled = index < current;
                    const isLast = index === size - 1;
                    if (filled) {
                        return (
                            <motion.span
                                key={index}
                                // Alternating tilt: stamps pressed by hand never line up.
                                style={{ rotate: index % 2 === 0 ? -8 : 7 }}
                                initial={{ scale: 0.3, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{
                                    delay: 0.06 * index,
                                    type: 'spring',
                                    stiffness: 420,
                                    damping: 18,
                                }}
                                className="flex size-9 items-center justify-center rounded-full bg-primary-500 ring-2 ring-primary-200 ring-offset-2 ring-offset-primary-10"
                            >
                                <Icon name={IconComponentsEnum.check} size={ESize.sm} color="text-white" />
                            </motion.span>
                        );
                    }
                    return (
                        <span
                            key={index}
                            className="flex size-9 items-center justify-center rounded-full border-2 border-dashed border-primary-100 text-xs font-semibold tabular-nums text-gray-400"
                        >
                            {isLast ? (
                                <Icon name={IconComponentsEnum.gift} size={ESize.sm} color="text-gray-400" />
                            ) : (
                                index + 1
                            )}
                        </span>
                    );
                })}
            </Div>
        </>
    );
}

function TierStep({
    tier,
    isNext,
    isLast,
    track,
    claiming,
    busy,
    onClaim,
}: Readonly<{
    tier: PresenceRewardTierView;
    isNext: boolean;
    isLast: boolean;
    track: PresenceTrack;
    claiming: boolean;
    busy: boolean;
    onClaim: () => void;
}>) {
    const t = useTranslations('espace.presence');
    const tCommon = useTranslations('common');
    const tone = TRACK_TONE[track];
    const ready = tier.claimable && !tier.claimed;
    const reached = tier.claimed || ready;
    const remaining = Math.max(1, tier.threshold - tier.progress);

    let node = (
        <span
            className={`flex size-9 items-center justify-center rounded-full bg-gray-50 ring-1 ${isNext ? 'ring-gray-300' : 'ring-gray-200'}`}
        >
            <Icon name={IconComponentsEnum.lock} size={ESize.sm} color="text-gray-400" />
        </span>
    );
    if (tier.claimed) {
        node = (
            <span className="flex size-9 items-center justify-center rounded-full bg-solid-success">
                <Icon name={IconComponentsEnum.check} size={ESize.sm} color="text-white" />
            </span>
        );
    } else if (ready) {
        node = (
            <span className="espace-ready flex size-9 items-center justify-center rounded-full bg-accent-500">
                <Icon name={IconComponentsEnum.gift} size={ESize.sm} color="text-white" />
            </span>
        );
    }

    return (
        <li className={`relative flex gap-3 ${isLast ? '' : 'pb-5'}`}>
            {isLast ? null : (
                <span
                    aria-hidden
                    className={`absolute bottom-0 start-[17px] top-9 w-0.5 rounded-full ${reached ? tone.rail : 'bg-gray-100'}`}
                />
            )}
            <span className="relative shrink-0">{node}</span>

            <Div className="min-w-0 flex-1 pt-0.5">
                <Label
                    variant={EVariantLabel.bodySmall}
                    color={tier.claimed ? 'text-gray-500' : 'text-gray-900'}
                    className="block"
                >
                    {tier.label}
                </Label>

                {tier.claimed ? (
                    <>
                        <Label variant={EVariantLabel.caption} color="text-success-600" className="block">
                            {t('claimed')}
                        </Label>
                        <TierPrize tier={tier} dimmed />
                    </>
                ) : null}

                {ready ? (
                    <>
                        <Label variant={EVariantLabel.caption} color="text-accent-600" className="block">
                            {t('ready')}
                        </Label>
                        <TierPrize tier={tier} />
                        <Button
                            id={`presence-claim-${tier.key}`}
                            type={EButtonType.primary}
                            size={EButtonSize.small}
                            text={t('claim')}
                            // The one action this screen exists for: it gets the accent, not the usual navy.
                            className="mt-2 bg-accent-500 hover:bg-accent-600 active:bg-accent-700"
                            isLoading={claiming}
                            loadingText={tCommon('processing')}
                            disabled={busy}
                            onClick={onClaim}
                        />
                    </>
                ) : null}

                {!reached ? (
                    <>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block tabular-nums">
                            {t('toGo', { count: remaining })} · {Math.min(tier.progress, tier.threshold)}/
                            {tier.threshold}
                        </Label>
                        {isNext ? (
                            <ProgressBar
                                value={tier.progress}
                                max={tier.threshold}
                                barClassName={tone.bar}
                                className="mt-2 h-1.5"
                                label={tier.label}
                            />
                        ) : null}
                        <TierPrize tier={tier} />
                    </>
                ) : null}
            </Div>
        </li>
    );
}

function TrackCard({
    track,
    stamp,
    index,
    claimingKey,
    busy,
    onClaim,
}: Readonly<{
    track: PresenceTrackView;
    stamp: { current: number; total: number; cardIndex: number } | null;
    index: number;
    claimingKey: string | null;
    busy: boolean;
    onClaim: (tier: PresenceRewardTierView) => void;
}>) {
    const t = useTranslations('espace.presence');
    const tone = TRACK_TONE[track.track];
    const next = nextLockedTier(track);

    return (
        <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
                duration: 0.35,
                delay: 0.06 * index,
                ease: [0.22, 1, 0.36, 1],
            }}
            className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4 tablet:p-5"
        >
            <Div className="flex items-start gap-3">
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone.tile}`}>
                    <EspaceGlyph name={track.glyph} className="size-6" />
                </span>
                <Div className="min-w-0 flex-1">
                    <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                        {t(track.titleKey)}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                        {t(track.hintKey)}
                    </Label>
                </Div>
                <Div className="shrink-0 text-end">
                    <Label as="p" variant={EVariantLabel.h4} color={tone.value} className="block tabular-nums">
                        {track.current}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                        {t('daysUnit', { count: track.current })}
                    </Label>
                </Div>
            </Div>

            {stamp ? <StampCard current={stamp.current} total={stamp.total} cardIndex={stamp.cardIndex} /> : null}

            {track.tiers.length === 0 ? (
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-4 block">
                    {t('noTiers')}
                </Label>
            ) : (
                <ol className="mt-5">
                    {track.tiers.map((tier, tierIndex) => (
                        <TierStep
                            key={tier.key}
                            tier={tier}
                            track={track.track}
                            isNext={next?.key === tier.key}
                            isLast={tierIndex === track.tiers.length - 1}
                            claiming={busy && claimingKey === `${track.track}:${tier.key}`}
                            busy={busy}
                            onClaim={() => onClaim(tier)}
                        />
                    ))}
                </ol>
            )}
        </motion.section>
    );
}

export default function EspacePresenceRewards() {
    const t = useTranslations('espace.presence');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [pending, setPending] = useState<{
        tier: PresenceRewardTierView;
        track: PresenceTrack;
    } | null>(null);
    const [burst, setBurst] = useState(0);

    const query = useQuery({
        queryKey: ['student-presence'],
        queryFn: fetchStudentPresence,
    });

    const claimMutation = useMutation({
        mutationFn: claimStudentPresenceReward,
        onSuccess: async (data) => {
            setPending(null);
            setBurst((value) => value + 1);
            openToast(tCommon('success'), t('claimSuccess', { label: data.label }), {
                type: EToastType.SUCCESS,
            });
            await queryClient.invalidateQueries({ queryKey: ['student-presence'] });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('claimFailed'), {
                type: EToastType.ERROR,
            });
        },
    });

    if (query.isLoading) {
        return (
            <Div className="flex justify-center py-12">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    if (query.error || !query.data) {
        return (
            <Div className="flex flex-col items-center gap-3 py-10">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                    {t('loadError')}
                </Label>
                <Button
                    id="presence-retry"
                    type={EButtonType.secondary}
                    text={t('retry')}
                    onClick={() => void query.refetch()}
                />
            </Div>
        );
    }

    const data = query.data;
    if (!data.enabled) {
        return (
            <Div className="flex flex-col items-center px-4 py-14 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-primary-25">
                    <Icon name={IconComponentsEnum.gift} size={ESize.lg} color="text-primary-500" />
                </span>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-4 block max-w-64">
                    {t('disabled')}
                </Label>
            </Div>
        );
    }

    const tracks = presenceTracks(data);
    const claimingKey = pending ? `${pending.track}:${pending.tier.key}` : null;

    return (
        <>
            <Div className="grid gap-4 lg:grid-cols-3">
                {tracks.map((track, index) => (
                    <TrackCard
                        key={track.track}
                        track={track}
                        index={index}
                        stamp={
                            track.track === 'STAMP'
                                ? {
                                      current: data.stamp.progressInCard,
                                      total: data.stamp.cardSize,
                                      cardIndex: data.stamp.cardIndex ?? 0,
                                  }
                                : null
                        }
                        claimingKey={claimingKey}
                        busy={claimMutation.isPending}
                        onClaim={(tier) => setPending({ tier, track: track.track })}
                    />
                ))}
            </Div>

            {pending ? (
                <ConfirmationModal
                    overlay
                    icon={IconComponentsEnum.gift}
                    iconBgColor="bg-primary-25"
                    iconColor="text-primary-500"
                    title={t('confirmTitle')}
                    description={t('confirmBody', {
                        label: pending.tier.label,
                        count: pending.tier.threshold,
                    })}
                    cancelBtnText={tCommon('cancel')}
                    submitBtnText={t('claim')}
                    isLoading={claimMutation.isPending}
                    onCancel={() => {
                        if (claimMutation.isPending) return;
                        setPending(null);
                    }}
                    onSubmit={() => {
                        if (claimMutation.isPending) return;
                        claimMutation.mutate({
                            track: pending.track,
                            tierKey: pending.tier.key,
                        });
                    }}
                />
            ) : null}

            <EspaceCelebration burst={burst} />
        </>
    );
}
