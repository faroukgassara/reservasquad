'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { EBadgeSize, EBadgeType, EVariantLabel } from '@/Enum/Enum';
import { formatDateTimeNumeric } from '@/lib/date-utils';
import { fetchWheelHistory, type WheelSpinRecord } from '@/lib/wheel-api';
import type { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';

const PER_PAGE = 10;

/** Every spin of the wheel: who spun it, what they won, and whether the prize was collected. */
export default function WheelSpinHistory() {
    const t = useTranslations('settings.wheel.history');
    const [page, setPage] = useState(1);
    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: ['wheel-history', page],
        queryFn: () => fetchWheelHistory({ page, perPage: PER_PAGE }),
    });

    const columns = useMemo(
        (): ITableColumn<WheelSpinRecord>[] => [
            {
                headerElement: {
                    value: 'createdAt',
                    label: t('date'),
                    mobile: 'secondary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell mainText={formatDateTimeNumeric(row.createdAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('student'),
                    mobile: 'primary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell mainText={`${row.client.firstName} ${row.client.lastName}`} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'label',
                    label: t('result'),
                    mobile: 'primary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell
                            mainText={row.label}
                            supportingText={
                                row.prizeKind === 'points' && row.points != null
                                    ? t('pointsWon', { count: row.points })
                                    : (row.productName ?? undefined)
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'cost',
                    label: t('spin'),
                    mobile: 'secondary',
                    render: (_: unknown, row: WheelSpinRecord) => (
                        <OrganismTable.Cell
                            mainText={row.cost > 0 ? t('paidSpin', { count: row.cost }) : t('freeSpin')}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('status'),
                    mobile: 'primary',
                    render: (_: unknown, row: WheelSpinRecord) => {
                        let text: string;
                        let type = EBadgeType.success;
                        if (row.prizeKind === 'nothing') {
                            text = t('statusNothing');
                            type = EBadgeType.primary;
                        } else if (row.prizeKind === 'points') {
                            text = t('statusCredited');
                        } else if (row.prizeKind === 'pass') {
                            text = t('statusApplied');
                        } else if (row.handedOver) {
                            text = t('statusHandedOver');
                        } else {
                            text = t('statusToHandOver');
                            type = EBadgeType.warning;
                        }
                        return (
                            <Div className="flex whitespace-nowrap py-1 laptop:px-4 laptop:py-3">
                                <Badge id={`wheel-spin-${row.id}`} text={text} type={type} size={EBadgeSize.small} />
                            </Div>
                        );
                    },
                },
            },
        ],
        [t],
    );

    return (
        <section className="flex flex-col gap-3">
            <Div className="flex flex-col gap-0.5">
                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold!">
                    {t('title')}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {t('subtitle')}
                </Label>
            </Div>
            {isError ? <ErrorState onRetry={() => void refetch()} /> : null}
            <OrganismTable<WheelSpinRecord>
                columns={columns}
                rows={data?.data ?? []}
                pageSize={PER_PAGE}
                searchable={false}
                isLoading={isLoading}
                emptyMessage={t('empty')}
                page={page}
                totalRows={data?.meta?.total ?? 0}
                onPageChange={setPage}
            />
        </section>
    );
}
