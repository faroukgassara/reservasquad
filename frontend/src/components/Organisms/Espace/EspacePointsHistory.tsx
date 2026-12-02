'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { fetchStudentPointsHistory, type StudentPointEvent } from '@/lib/student-api';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';

const KNOWN_REASONS = ['POS_PURCHASE', 'REDEMPTION', 'ADJUSTMENT', 'REFERRAL'] as const;
type KnownReason = (typeof KNOWN_REASONS)[number];

function isKnownReason(reason: string): reason is KnownReason {
    return (KNOWN_REASONS as readonly string[]).includes(reason);
}

export default function EspacePointsHistory() {
    const t = useTranslations('espace');
    const locale = useLocale();
    const formatPoints = useFormatPoints();
    const historyQuery = useQuery({
        queryKey: ['student-points-history'],
        queryFn: () => fetchStudentPointsHistory(1, 30),
    });

    if (historyQuery.isLoading) {
        return (
            <Div className="flex justify-center py-12">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    if (historyQuery.error) {
        return (
            <Div className="flex flex-col items-center gap-3 py-10">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                    {t('loadError')}
                </Label>
                <Button
                    id="espace-history-retry"
                    type={EButtonType.secondary}
                    text={t('retry')}
                    onClick={() => void historyQuery.refetch()}
                />
            </Div>
        );
    }

    const rows = historyQuery.data?.data ?? [];
    if (rows.length === 0) {
        return (
            <Div className="flex flex-col items-center px-4 py-14 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-primary-25">
                    <Icon name={IconComponentsEnum.clock} size={ESize.lg} color="text-primary-500" />
                </span>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-4 block max-w-64">
                    {t('classement.historyEmpty')}
                </Label>
            </Div>
        );
    }

    const reasonLabel = (row: StudentPointEvent) =>
        isKnownReason(row.reason) ? t(`classement.reasons.${row.reason}`) : row.reason;

    // Corrections made by the till carry an English staff note; students see a translated label.
    const correctionLabel = (row: StudentPointEvent): string | null => {
        if (row.refType === 'PosRefund') return t('classement.reasons.REFUND');
        if (row.refType === 'SaleOrderCancel' || row.refType === 'SubscriptionCancel') {
            return t('classement.reasons.REWARD_CANCELLED');
        }
        // Referral bonus: the ledger note holds the friend's first name.
        if (row.reason === 'REFERRAL') {
            const friend = row.label?.trim();
            return friend ? `${t('classement.reasons.REFERRAL')} — ${friend}` : t('classement.reasons.REFERRAL');
        }
        return null;
    };

    return (
        <ul className="space-y-1">
            {rows.map((row) => {
                const gain = row.delta >= 0;
                const date = new Date(row.createdAt).toLocaleDateString(locale, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                });
                const correction = correctionLabel(row);
                const label = correction ?? row.label;
                const hasLabel = Boolean(label?.trim());

                return (
                    <li key={row.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 odd:bg-gray-25 tablet:px-3">
                        <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                                gain ? 'bg-success-50' : 'bg-accent-25'
                            }`}
                        >
                            <Icon
                                name={gain ? IconComponentsEnum.arrowUp : IconComponentsEnum.arrowDown}
                                size={ESize.sm}
                                color={gain ? 'text-success-700' : 'text-accent-600'}
                            />
                        </span>
                        <Div className="min-w-0 flex-1">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block truncate">
                                {hasLabel ? label : reasonLabel(row)}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block truncate">
                                {hasLabel ? `${reasonLabel(row)} · ${date}` : date}
                            </Label>
                        </Div>
                        <Div className="shrink-0 text-end">
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color={gain ? 'text-success-700' : 'text-accent-600'}
                                className="block tabular-nums"
                            >
                                {gain ? `+${formatPoints(row.delta)}` : formatPoints(row.delta)}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-400" className="block tabular-nums">
                                {t('classement.historyBalanceAfter', { count: formatPoints(row.balanceAfter) })}
                            </Label>
                        </Div>
                    </li>
                );
            })}
        </ul>
    );
}
