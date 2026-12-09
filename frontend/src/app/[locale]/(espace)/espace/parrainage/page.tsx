'use client';

import { useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType, EVariantLabel } from '@/Enum/Enum';
import { Routes } from '@/lib/routes';
import { fetchStudentReferral } from '@/lib/student-api';
import { formatDateNumeric } from '@/lib/date-utils';

const subscribeNoop = () => () => undefined;
const canNativeShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/** Absolute sign-up link carrying the code; the friend lands on the register form with it applied. */
function shareLinkFor(code: string) {
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    return `${origin}${Routes.Espace.register}?ref=${encodeURIComponent(code)}`;
}

export default function EspaceParrainagePage() {
    const t = useTranslations('espace.referral');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [copied, setCopied] = useState(false);
    const nativeShare = useSyncExternalStore(subscribeNoop, canNativeShare, () => false);

    const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['student-referral'], queryFn: fetchStudentReferral });

    const link = data?.code ? shareLinkFor(data.code) : '';
    const points = data?.rewardPoints ?? 0;
    const inviteLimit = data?.inviteLimit ?? 0;
    const invitesUsed = data?.invitesUsed ?? 0;
    const invitesRemaining = data?.invitesRemaining ?? Math.max(0, inviteLimit - invitesUsed);
    const canInvite = data?.canInvite ?? invitesRemaining > 0;

    const copy = async () => {
        if (!canInvite || !link) return;
        try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            openToast(tCommon('error'), t('copyFailed'), { type: EToastType.ERROR });
        }
    };

    const share = async () => {
        if (!canInvite || !link) return;
        try {
            await navigator.share({ title: t('shareTitle'), text: t('shareText', { points }), url: link });
        } catch {
            // Closing the share sheet rejects too: nothing to report.
        }
    };

    return (
        <Div className="mx-auto w-full max-w-3xl">
            {/* The reward is a setting: say nothing about points until the real figure is here. */}
            <EspacePageHeader title={t('title')} subtitle={data ? t('subtitle', { points }) : undefined} />

            {isLoading ? (
                <Skeleton className="mt-5 h-44 w-full rounded-2xl" />
            ) : isError && !data ? (
                <ErrorState className="mt-5" message={t('loadFailed')} onRetry={() => void refetch()} />
            ) : !data?.code ? (
                <Div className="mt-5 rounded-2xl border border-gray-200 bg-white p-6 text-center">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                        {t('loadFailed')}
                    </Label>
                </Div>
            ) : (
                <>
                    <Div className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 tablet:p-6">
                        <ol className="grid gap-3 tablet:grid-cols-3">
                            {(['step1', 'step2', 'step3'] as const).map((key, index) => (
                                <li key={key} className="flex items-start gap-3 rounded-xl bg-gray-50 p-3">
                                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-500 text-sm font-semibold text-[#fff]">
                                        {index + 1}
                                    </span>
                                    <Label variant={EVariantLabel.caption} color="text-gray-700" className="block">
                                        {t(key, { points })}
                                    </Label>
                                </li>
                            ))}
                        </ol>

                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-5 block font-medium">
                            {t('linkLabel')}
                        </Label>
                        {canInvite ? (
                            <>
                                <Div className="mt-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5">
                                    <span className="block select-all break-all font-mono text-sm text-gray-900">{link}</span>
                                </Div>
                                <Div className="mt-3 flex flex-wrap gap-2">
                                    <Button
                                        id="espace-referral-copy"
                                        type={EButtonType.primary}
                                        text={copied ? t('copied') : t('copy')}
                                        onClick={() => void copy()}
                                    />
                                    {nativeShare ? (
                                        <Button
                                            id="espace-referral-share"
                                            type={EButtonType.secondary}
                                            text={t('share')}
                                            onClick={() => void share()}
                                        />
                                    ) : null}
                                </Div>
                            </>
                        ) : (
                            <Label variant={EVariantLabel.bodySmall} color="text-warning-700" className="mt-2 block">
                                {t('limitReached', { limit: inviteLimit })}
                            </Label>
                        )}
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-3 block">
                            {t('slots', {
                                remaining: invitesRemaining,
                                used: invitesUsed,
                                limit: inviteLimit,
                            })}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-1 block">
                            {t('rules', { limit: inviteLimit })}
                        </Label>
                    </Div>

                    <Div className="mt-8 flex flex-wrap items-end justify-between gap-2">
                        <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                            {t('friendsTitle', { count: data.friends.length })}
                        </Label>
                        <Label as="p" variant={EVariantLabel.bodySmall} color="text-success-700" className="block font-semibold">
                            {t('earned', { points: data.earnedPoints })}
                        </Label>
                    </Div>

                    {data.friends.length === 0 ? (
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-3 block">
                            {t('friendsEmpty')}
                        </Label>
                    ) : (
                        <ul className="mt-3 flex flex-col gap-2">
                            {data.friends.map((friend) => (
                                <li
                                    key={friend.id}
                                    className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3"
                                >
                                    <Div className="min-w-0">
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block truncate font-semibold">
                                            {friend.name}
                                        </Label>
                                        {friend.joinedAt ? (
                                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                                {t('joinedOn', { date: formatDateNumeric(friend.joinedAt) })}
                                            </Label>
                                        ) : null}
                                    </Div>
                                    {friend.rewardedAt ? (
                                        <span className="inline-flex shrink-0 items-center rounded-full bg-success-50 px-2.5 py-0.5 text-xs font-semibold text-success-700">
                                            {t('friendRewarded', { points })}
                                        </span>
                                    ) : (
                                        <span className="inline-flex shrink-0 items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-xs font-semibold text-warning-700">
                                            {t('friendPending')}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </Div>
    );
}
