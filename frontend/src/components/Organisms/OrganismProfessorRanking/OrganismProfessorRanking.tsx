'use client';

import { useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Badge from '@/components/Primitives/Badge/Badge';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import { fetchProfessorRanking, type ProfessorRankingRow } from '@/lib/professor-api';
import { formatMoney } from '@/lib/reservation-api';
import { Routes } from '@/lib/routes';
import { EBadgeSize, EBadgeType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import type {
    ITableColumn,
    ITableSortConfig,
    TTableSortDirection,
} from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { formatNumber } from '@/lib/format';

type RankedRow = ProfessorRankingRow & { name: string; rank: number };

function topBy(rows: RankedRow[], key: 'revenue' | 'hours' | 'unpaid'): RankedRow | undefined {
    return rows.reduce<RankedRow | undefined>(
        (best, row) => (row[key] > 0 && (!best || row[key] > best[key]) ? row : best),
        undefined,
    );
}

const OrganismProfessorRanking = () => {
    const t = useTranslations('admin.professors.ranking');
    const locale = useLocale();
    const router = useRouter();
    const [sortConfig, setSortConfig] = useState<ITableSortConfig>({ key: 'revenue', direction: 'desc' });

    // Always the whole period: the ranking is not filtered by month.
    const { data, isLoading } = useQuery({
        queryKey: ['professor-ranking', 'all'],
        queryFn: () => fetchProfessorRanking({}),
    });

    const rows = useMemo<RankedRow[]>(
        () =>
            (data?.rows ?? []).map((row, index) => ({
                ...row,
                name: `${row.firstName} ${row.lastName}`,
                rank: index + 1,
            })),
        [data],
    );

    const numberFormat = useMemo(
        () => ({ format: (value: number) => formatNumber(value, { maximumFractionDigits: 1 }, locale) }),
        [locale],
    );

    const cards = useMemo(() => {
        const topRevenue = topBy(rows, 'revenue');
        const topHours = topBy(rows, 'hours');
        const topUnpaid = topBy(rows, 'unpaid');
        return [
            {
                id: 'revenue',
                icon: IconComponentsEnum.star,
                iconBg: 'bg-primary-25',
                iconColor: 'text-primary-500' as const,
                label: t('topRevenue'),
                value: topRevenue?.name ?? '—',
                amount: topRevenue ? formatMoney(topRevenue.revenue) : undefined,
            },
            {
                id: 'hours',
                icon: IconComponentsEnum.clock,
                iconBg: 'bg-success-50',
                iconColor: 'text-success-700' as const,
                label: t('mostHours'),
                value: topHours?.name ?? '—',
                amount: topHours ? t('hoursValue', { hours: numberFormat.format(topHours.hours) }) : undefined,
            },
            {
                id: 'unpaid',
                icon: IconComponentsEnum.alert,
                iconBg: 'bg-warning-50',
                iconColor: 'text-warning-700' as const,
                label: t('mostUnpaid'),
                value: topUnpaid?.name ?? '—',
                amount: topUnpaid ? formatMoney(topUnpaid.unpaid) : undefined,
            },
        ];
    }, [numberFormat, rows, t]);

    const columns = useMemo(
        (): ITableColumn<RankedRow>[] => [
            {
                headerElement: {
                    value: 'name',
                    label: t('teacher'),
                    mobile: 'primary',
                    sortable: true,
                    render: (_: unknown, row: RankedRow) => (
                        <OrganismTable.Cell
                            mainText={`${row.rank}. ${row.name}`}
                            supportingText={row.specialty ?? undefined}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'revenue',
                    label: t('revenue'),
                    mobile: 'secondary',
                    sortable: true,
                    render: (_: unknown, row: RankedRow) => (
                        <OrganismTable.Cell
                            mainText={formatMoney(row.revenue)}
                            supportingText={t('paidValue', { amount: formatMoney(row.paid) })}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'hours',
                    label: t('hours'),
                    mobile: 'secondary',
                    sortable: true,
                    render: (_: unknown, row: RankedRow) => (
                        <OrganismTable.Cell mainText={t('hoursValue', { hours: numberFormat.format(row.hours) })} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'sessions',
                    label: t('sessions'),
                    mobile: 'secondary',
                    sortable: true,
                    render: (_: unknown, row: RankedRow) => (
                        <OrganismTable.Cell
                            mainText={String(row.sessions)}
                            supportingText={
                                row.cancelled > 0 ? t('cancelledValue', { count: row.cancelled }) : undefined
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'unpaid',
                    label: t('unpaid'),
                    mobile: 'secondary',
                    sortable: true,
                    render: (_: unknown, row: RankedRow) => (
                        <Badge
                            id={`ranking-unpaid-${row.professorId}`}
                            text={
                                row.unpaid > 0
                                    ? formatMoney(row.unpaid)
                                    : `${formatMoney(0)} · ${t('allPaid')}`
                            }
                            type={row.unpaid > 0 ? EBadgeType.warning : EBadgeType.success}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'avgPaymentDelayDays',
                    label: t('avgDelay'),
                    mobile: 'secondary',
                    sortable: true,
                    render: (_: unknown, row: RankedRow) => (
                        <OrganismTable.Cell
                            mainText={
                                row.avgPaymentDelayDays == null
                                    ? '—'
                                    : t('daysValue', { days: numberFormat.format(row.avgPaymentDelayDays) })
                            }
                        />
                    ),
                },
            },
        ],
        [numberFormat, t],
    );

    return (
        <Div className="flex flex-col gap-4">
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                {t('hint')}
            </Label>

            <Div className="grid grid-cols-1 gap-3 sm:grid-cols-2 laptop:grid-cols-3">
                {cards.map((card) => (
                    <StatCard
                        key={card.id}
                        icon={card.icon}
                        iconBg={card.iconBg}
                        iconColor={card.iconColor}
                        label={card.label}
                        value={card.value}
                        isLoading={isLoading}
                        action={
                            !isLoading && card.amount ? (
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="font-semibold tabular-nums">
                                    {card.amount}
                                </Label>
                            ) : undefined
                        }
                    />
                ))}
            </Div>

            <OrganismTable<RankedRow>
                columns={columns}
                rows={rows}
                pageSize={50}
                sortConfig={sortConfig}
                onSort={(key: string, direction: TTableSortDirection) => setSortConfig({ key, direction })}
                onClickRow={(row) => router.push(Routes.Professors.show(row.professorId))}
                isLoading={isLoading}
                emptyMessage={t('empty')}
            />
        </Div>
    );
};

export default OrganismProfessorRanking;
