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
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { getMediaUrl } from '@/lib/media-url';
import { formatMoney } from '@/lib/format';
import { fetchStudentRewards, redeemStudentReward } from '@/lib/student-api';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';

type RewardKind = 'pass' | 'buvette';

interface ShopItem {
    kind: RewardKind;
    id: string;
    name: string;
    price: number;
    pointsCost: number;
    imageUrl: string | null;
    meta: string | null;
}

interface ShopSection {
    id: string;
    title: string;
    items: ShopItem[];
    notice: { title: string; body: string } | null;
}

function RewardCard({
    item,
    balance,
    redeeming,
    busy,
    onRedeem,
}: Readonly<{
    item: ShopItem;
    balance: number;
    redeeming: boolean;
    busy: boolean;
    onRedeem: () => void;
}>) {
    const t = useTranslations('espace.classement');
    const tCommon = useTranslations('common');
    const formatPoints = useFormatPoints();
    const enough = balance >= item.pointsCost;
    const image = getMediaUrl(item.imageUrl);

    return (
        <li
            className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-3.5 transition-[border-color,box-shadow] duration-200 ${
                enough ? 'hover:border-primary-100 hover:shadow-md' : ''
            }`}
        >
            <Div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <span
                    className={`relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl ${
                        enough ? 'bg-primary-25' : 'bg-gray-50'
                    }`}
                >
                    {image ? (
                        <Image src={image} alt="" fill sizes="44px" className="object-cover" unoptimized />
                    ) : (
                        <Icon
                            name={
                                enough
                                    ? item.kind === 'pass'
                                        ? IconComponentsEnum.calendar
                                        : IconComponentsEnum.gift
                                    : IconComponentsEnum.lock
                            }
                            size={ESize.md}
                            color={enough ? 'text-primary-500' : 'text-gray-400'}
                        />
                    )}
                </span>
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-(--espace-gold)/20 py-1 pe-2.5 ps-1.5 text-xs font-semibold tabular-nums text-warning-800">
                    <EspaceGlyph name="coin" className="size-4 shrink-0 text-(--espace-gold)" />
                    {t('rewardsPoints', { count: formatPoints(item.pointsCost) })}
                </span>
            </Div>

            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="mt-3 line-clamp-2 block">
                {item.name}
            </Label>
            <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                {t('rewardsWorth', { price: formatMoney(item.price) })}
                {item.meta ? ` · ${item.meta}` : ''}
            </Label>

            <Div className="mt-auto pt-3.5">
                {enough ? (
                    <Button
                        id={`espace-reward-redeem-${item.id}`}
                        type={EButtonType.primary}
                        size={EButtonSize.small}
                        text={t('rewardsRedeem')}
                        className="w-full justify-center"
                        isLoading={redeeming}
                        loadingText={tCommon('processing')}
                        disabled={busy}
                        onClick={onRedeem}
                    />
                ) : (
                    <>
                        <ProgressBar
                            value={balance}
                            max={item.pointsCost}
                            barClassName="bg-(--espace-gold)"
                            className="h-1.5"
                            label={item.name}
                        />
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-1.5 block tabular-nums">
                            {t('rewardsToGo', { count: formatPoints(item.pointsCost - balance) })}
                        </Label>
                    </>
                )}
            </Div>
        </li>
    );
}

export default function EspaceRewardShop({ fallbackBalance }: Readonly<{ fallbackBalance: number }>) {
    const t = useTranslations('espace');
    const tCommon = useTranslations('common');
    const formatPoints = useFormatPoints();
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [filter, setFilter] = useState('all');
    const [pending, setPending] = useState<ShopItem | null>(null);
    const [burst, setBurst] = useState(0);

    const rewardsQuery = useQuery({ queryKey: ['student-rewards'], queryFn: fetchStudentRewards });

    const redeemMutation = useMutation({
        mutationFn: redeemStudentReward,
        onSuccess: async () => {
            setPending(null);
            setBurst((value) => value + 1);
            openToast(tCommon('success'), t('classement.rewardsSuccess'), { type: EToastType.SUCCESS });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['student-me'] }),
                queryClient.invalidateQueries({ queryKey: ['student-rewards'] }),
                queryClient.invalidateQueries({ queryKey: ['student-points-history'] }),
            ]);
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('classement.rewardsFailed'), {
                type: EToastType.ERROR,
            });
        },
    });

    if (rewardsQuery.isLoading) {
        return (
            <Div className="flex justify-center py-12">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    if (rewardsQuery.error || !rewardsQuery.data) {
        return (
            <Div className="flex flex-col items-center gap-3 py-10">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                    {t('loadError')}
                </Label>
                <Button
                    id="espace-rewards-retry"
                    type={EButtonType.secondary}
                    text={t('retry')}
                    onClick={() => void rewardsQuery.refetch()}
                />
            </Div>
        );
    }

    const catalog = rewardsQuery.data;
    const balance = catalog.pointsBalance ?? fallbackBalance;
    const existingPassName = catalog.existingPass?.productName ?? '';

    let passNotice: ShopSection['notice'] = null;
    if (catalog.passBlockReason === 'active') {
        passNotice = {
            title: t('classement.rewardsPassActiveTitle'),
            body: t('classement.rewardsPassActiveBody', { name: existingPassName }),
        };
    } else if (catalog.passBlockReason === 'pending_today') {
        passNotice = {
            title: t('classement.rewardsPassPendingTitle'),
            body: t('classement.rewardsPassPendingBody', { name: existingPassName }),
        };
    }
    const passesOpen = catalog.canRedeemPass !== false && !passNotice;

    const sections: ShopSection[] = [
        {
            id: 'passes',
            title: t('classement.rewardsCatalog'),
            notice: passNotice,
            items: passesOpen
                ? catalog.passes.map((pass) => ({
                      kind: 'pass' as const,
                      id: pass.id,
                      name: pass.name,
                      price: pass.price,
                      pointsCost: pass.pointsCost,
                      imageUrl: pass.imageUrl,
                      meta:
                          pass.duration && pass.unit
                              ? t('passes.duration', {
                                    count: pass.duration,
                                    unit: t(`passes.unit${pass.unit}`),
                                })
                              : null,
                  }))
                : [],
        },
        ...catalog.categories.map((category) => ({
            id: category.id,
            title: category.name ?? t('classement.rewardsOtherCategory'),
            notice: null,
            items: category.products.map((product) => ({
                kind: 'buvette' as const,
                id: product.id,
                name: product.name,
                price: product.price,
                pointsCost: product.pointsCost,
                imageUrl: product.imageUrl,
                meta: null,
            })),
        })),
    ].filter((section) => section.items.length > 0 || section.notice);

    if (sections.length === 0) {
        return (
            <Div className="flex flex-col items-center px-4 py-14 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-primary-25">
                    <Icon name={IconComponentsEnum.gift} size={ESize.lg} color="text-primary-500" />
                </span>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-4 block max-w-64">
                    {t('classement.rewardsEmptyBuvette')}
                </Label>
            </Div>
        );
    }

    const activeFilter = sections.some((section) => section.id === filter) ? filter : 'all';
    const visible = activeFilter === 'all' ? sections : sections.filter((section) => section.id === activeFilter);
    const affordable = sections.reduce(
        (total, section) => total + section.items.filter((item) => balance >= item.pointsCost).length,
        0,
    );
    const pendingKey = pending ? `${pending.kind}:${pending.id}` : null;

    return (
        <>
            <Div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900">
                    {t('classement.shopTitle')}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="tabular-nums">
                    {t('classement.shopAffordable', { count: affordable })}
                </Label>
            </Div>

            {sections.length > 1 ? (
                <Div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {[{ id: 'all', title: t('classement.shopAll') }, ...sections].map((option) => {
                        const active = option.id === activeFilter;
                        return (
                            <button
                                key={option.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setFilter(option.id)}
                                className={`ds-btn shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                                    active
                                        ? 'bg-primary-500 text-white'
                                        : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                                }`}
                            >
                                {option.title}
                            </button>
                        );
                    })}
                </Div>
            ) : null}

            <Div className="mt-5 space-y-7">
                {visible.map((section) => (
                    <section key={section.id}>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mb-3 block">
                            {section.title}
                        </Label>

                        {section.notice ? (
                            <Div className="flex items-start gap-3 rounded-2xl bg-primary-10 px-4 py-3.5 ring-1 ring-primary-50">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-solid-success">
                                    <Icon name={IconComponentsEnum.check} size={ESize.sm} color="text-white" />
                                </span>
                                <Div className="min-w-0">
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block">
                                        {section.notice.title}
                                    </Label>
                                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                        {section.notice.body}
                                    </Label>
                                </Div>
                            </Div>
                        ) : null}

                        {section.items.length > 0 ? (
                            <motion.ul
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                                className="grid grid-cols-2 gap-3 tablet:grid-cols-3 lg:grid-cols-4"
                            >
                                {section.items.map((item) => (
                                    <RewardCard
                                        key={`${item.kind}:${item.id}`}
                                        item={item}
                                        balance={balance}
                                        redeeming={
                                            redeemMutation.isPending && pendingKey === `${item.kind}:${item.id}`
                                        }
                                        busy={redeemMutation.isPending}
                                        onRedeem={() => setPending(item)}
                                    />
                                ))}
                            </motion.ul>
                        ) : null}
                    </section>
                ))}
            </Div>

            {pending ? (
                <ConfirmationModal
                    overlay
                    icon={IconComponentsEnum.gift}
                    iconBgColor="bg-primary-25"
                    iconColor="text-primary-500"
                    title={t('classement.rewardsConfirmTitle')}
                    description={t('classement.rewardsConfirm', {
                        name: pending.name,
                        points: formatPoints(pending.pointsCost),
                    })}
                    cancelBtnText={tCommon('cancel')}
                    submitBtnText={t('classement.rewardsConfirmAction')}
                    isLoading={redeemMutation.isPending}
                    onCancel={() => {
                        if (redeemMutation.isPending) return;
                        setPending(null);
                    }}
                    onSubmit={() => {
                        if (redeemMutation.isPending) return;
                        redeemMutation.mutate({ kind: pending.kind, productId: pending.id, quantity: 1 });
                    }}
                />
            ) : null}

            <EspaceCelebration burst={burst} />
        </>
    );
}
