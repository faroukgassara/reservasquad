'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import { EBadgeSize, EBadgeType, IconComponentsEnum } from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { fetchPresenceToday, type PresenceEntry, type PresenceKind } from '@/lib/pos-api';

function formatTime(value: string, locale: string): string {
    return new Date(value).toLocaleTimeString(locale === 'ar' ? 'ar-u-nu-latn' : locale, {
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function PosPresencePage() {
    const t = useTranslations('pos.presence');
    const tCommon = useTranslations('common');
    const locale = useLocale();

    const { data, isLoading } = useQuery({
        queryKey: ['pos-presence-today'],
        queryFn: fetchPresenceToday,
        refetchInterval: 30_000,
    });

    const entries = data?.entries ?? [];

    const columns = useMemo(
        (): ITableColumn<PresenceEntry>[] => [
            {
                headerElement: {
                    value: 'name',
                    label: tCommon('name'),
                    sortable: true,
                    width: '240px',
                    mobile: 'primary',
                    render: (_: unknown, row: PresenceEntry) => <OrganismTable.Cell mainText={row.name} />,
                },
            },
            {
                headerElement: {
                    value: 'phone',
                    label: tCommon('phone'),
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: PresenceEntry) => <OrganismTable.Cell mainText={row.phone || '—'} />,
                },
            },
            {
                headerElement: {
                    value: 'passName',
                    label: t('pass'),
                    sortable: true,
                    width: '260px',
                    mobile: 'secondary',
                    render: (_: unknown, row: PresenceEntry) => (
                        <OrganismTable.Cell mainText={row.passName || '—'} supportingText={row.passNumber || undefined} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'kind',
                    label: t('kind'),
                    width: '150px',
                    mobile: 'secondary',
                    render: (_: unknown, row: PresenceEntry) =>
                        row.kind ? (
                            <Badge
                                id={`presence-kind-${row.id}`}
                                text={kindLabel(row.kind, t)}
                                type={row.kind === 'DAY_PASS' ? EBadgeType.primary : EBadgeType.success}
                                size={EBadgeSize.small}
                            />
                        ) : (
                            <OrganismTable.Cell mainText="—" />
                        ),
                },
            },
            {
                headerElement: {
                    value: 'arrivedAt',
                    label: t('arrived'),
                    sortable: true,
                    width: '120px',
                    mobile: 'primary',
                    render: (_: unknown, row: PresenceEntry) => (
                        <OrganismTable.Cell mainText={formatTime(row.arrivedAt, locale)} />
                    ),
                },
            },
        ],
        [locale, t, tCommon],
    );

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={
                <Div className="flex flex-col gap-6">
                    <Div className="max-w-xs">
                        <StatCard
                            icon={IconComponentsEnum.userCheck}
                            iconBg="bg-primary-50"
                            iconColor="text-primary-600"
                            label={t('inCentre')}
                            value={data ? String(data.count) : '—'}
                            isLoading={isLoading}
                        />
                    </Div>
                    <OrganismTable<PresenceEntry>
                        columns={columns}
                        rows={entries}
                        pageSize={20}
                        searchable
                        placeholder={tCommon('search')}
                        isLoading={isLoading}
                        emptyMessage={t('empty')}
                    />
                </Div>
            }
        />
    );
}

function kindLabel(kind: PresenceKind, t: (key: 'dayPass' | 'subscription') => string): string {
    return kind === 'DAY_PASS' ? t('dayPass') : t('subscription');
}
