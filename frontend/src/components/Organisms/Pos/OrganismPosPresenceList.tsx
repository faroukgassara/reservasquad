'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import PosPhotoCell from '@/components/Organisms/Pos/PosPhotoCell';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Label from '@/components/Primitives/Label/Label';
import StatCard from '@/components/Primitives/StatCard/StatCard';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { EBadgeSize, EBadgeType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { fetchPresenceToday, type PresenceEntry, type PresenceKind } from '@/lib/pos-api';

export const PRESENCE_TODAY_QUERY_KEY = ['pos-presence-today'] as const;

// One colour per value, so the two columns read at a glance: membership green, day pass purple,
// full day blue, half day amber, night half day black. None is red, which would read as a problem.
const DAY_PASS_BADGE = 'bg-purple-100 text-purple-800';
const FULL_DAY_BADGE = 'bg-sky-100 text-sky-800';
// Fixed hex values so it stays black in dark mode too; the ring keeps it visible there.
const NIGHT_BADGE = 'bg-[#000] text-[#fff] ring-1 ring-gray-300';

type PresenceTab = 'present' | 'halfDay' | 'expected';
type KindFilter = 'ALL' | PresenceKind;

/** Long names and pass titles wrap instead of widening the table into a sideways scroll. */
const WRAP_CELL = '[&_*]:whitespace-normal!';

function formatTime(value: string, locale: string): string {
    return new Date(value).toLocaleTimeString(locale === 'ar' ? 'ar-u-nu-latn' : locale, {
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function OrganismPosPresenceList() {
    const t = useTranslations('pos.presence');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const [tab, setTab] = useState<PresenceTab>('present');
    const [kind, setKind] = useState<KindFilter>('ALL');

    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: PRESENCE_TODAY_QUERY_KEY,
        queryFn: fetchPresenceToday,
        refetchInterval: 30_000,
    });

    const entries = data?.entries ?? [];
    const counts = data?.counts ?? {
        inCentre: data?.count ?? 0,
        halfDay: 0,
        expectedToLeave: 0,
    };

    const rows = useMemo(() => {
        return entries.filter((entry) => {
            if (kind !== 'ALL' && entry.kind !== kind) return false;
            if (tab === 'halfDay') return entry.halfDay === true;
            if (tab === 'expected') return entry.expectedToLeave === true;
            return entry.countsInCentre !== false;
        });
    }, [entries, kind, tab]);

    const columns = useMemo(
        (): ITableColumn<PresenceEntry>[] => [
            {
                headerElement: {
                    // Keyed on the phone so the search box still finds a student by number.
                    value: 'phone',
                    label: t('photo'),
                    mobile: 'secondary',
                    // Initials stand in for a student who has no photo.
                    render: (_: unknown, row: PresenceEntry) => {
                        const [firstName, ...rest] = row.name.split(' ');
                        return <PosPhotoCell firstName={firstName} lastName={rest.join(' ')} imageUrl={row.imageUrl} />;
                    },
                },
            },
            {
                headerElement: {
                    value: 'name',
                    label: tCommon('name'),
                    sortable: true,
                    mobile: 'primary',
                    render: (_: unknown, row: PresenceEntry) => (
                        <OrganismTable.Cell mainText={row.name} cellClassName={WRAP_CELL} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'passName',
                    label: t('pass'),
                    sortable: true,
                    mobile: 'secondary',
                    render: (_: unknown, row: PresenceEntry) => (
                        <OrganismTable.Cell
                            mainText={row.passName || '—'}
                            supportingText={row.passNumber || undefined}
                            cellClassName={WRAP_CELL}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'kind',
                    searchable: false,
                    label: t('kind'),
                    mobile: 'secondary',
                    render: (_: unknown, row: PresenceEntry) =>
                        row.kind ? (
                            <Badge
                                id={`presence-kind-${row.id}`}
                                text={row.kind === 'DAY_PASS' ? t('dayPass') : t('subscription')}
                                type={EBadgeType.success}
                                className={row.kind === 'DAY_PASS' ? DAY_PASS_BADGE : undefined}
                                size={EBadgeSize.small}
                            />
                        ) : (
                            <OrganismTable.Cell mainText="—" />
                        ),
                },
            },
            {
                headerElement: {
                    value: 'halfDay',
                    searchable: false,
                    label: t('session'),
                    mobile: 'secondary',
                    render: (_: unknown, row: PresenceEntry) => (
                        <Badge
                            id={`presence-session-${row.id}`}
                            text={row.halfDay ? t('halfDay') : t('fullDay')}
                            type={EBadgeType.warning}
                            className={!row.halfDay ? FULL_DAY_BADGE : /nuit/i.test(row.passName ?? '') ? NIGHT_BADGE : undefined}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'arrivedAt',
                    label: t('arrived'),
                    sortable: true,
                    mobile: 'primary',
                    render: (_: unknown, row: PresenceEntry) => (
                        <OrganismTable.Cell mainText={formatTime(row.arrivedAt, locale)} />
                    ),
                },
            },
        ],
        [locale, t, tCommon],
    );

    const emptyMessage = tab === 'halfDay' ? t('emptyHalfDay') : tab === 'expected' ? t('emptyExpected') : t('empty');
    const kindFilters: Array<{ id: KindFilter; label: string }> = [
        { id: 'ALL', label: t('filterAll') },
        { id: 'DAY_PASS', label: t('dayPass') },
        { id: 'SUBSCRIPTION', label: t('subscription') },
    ];

    // A failed refresh keeps the last list on screen; a failed first load must not look empty.
    if (isError && !data) return <ErrorState onRetry={() => void refetch()} />;

    return (
        <Div className="flex flex-col gap-4">
            <Div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                    icon={IconComponentsEnum.userCheck}
                    iconBg="bg-primary-50"
                    iconColor="text-primary-600"
                    label={t('inCentre')}
                    value={data ? String(counts.inCentre) : '—'}
                    isLoading={isLoading}
                />
                <StatCard
                    icon={IconComponentsEnum.clock}
                    iconBg="bg-warning-50"
                    iconColor="text-warning-700"
                    label={t('halfDay')}
                    value={data ? String(counts.halfDay) : '—'}
                    isLoading={isLoading}
                />
                <StatCard
                    icon={IconComponentsEnum.logOut}
                    iconBg="bg-accent-50"
                    iconColor="text-accent-600"
                    label={t('expectedToLeave')}
                    value={data ? String(counts.expectedToLeave) : '—'}
                    isLoading={isLoading}
                />
            </Div>
            {data?.afterHalfDay ? (
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {t('afterCutoff')}
                </Label>
            ) : null}
            <Tabs
                variant="pills"
                value={tab}
                onChange={(value) => setTab(value as PresenceTab)}
                options={[
                    { value: 'present', label: t('inCentre') },
                    { value: 'halfDay', label: t('halfDay') },
                    { value: 'expected', label: t('expectedToLeave') },
                ]}
            />
            <Div className="flex flex-wrap gap-2" role="group" aria-label={t('kind')}>
                {kindFilters.map((filter) => {
                    const selected = kind === filter.id;
                    return (
                        <button
                            key={filter.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setKind(filter.id)}
                            className={twMerge(
                                'min-h-11 cursor-pointer rounded-full border px-3 py-1',
                                selected
                                    ? 'border-primary-500 bg-primary-50'
                                    : 'border-gray-200 bg-white hover:bg-gray-50',
                            )}
                        >
                            <Label
                                variant={EVariantLabel.caption}
                                color={selected ? 'text-primary-700' : 'text-gray-600'}
                            >
                                {filter.label}
                            </Label>
                        </button>
                    );
                })}
            </Div>
            <OrganismTable<PresenceEntry>
                columns={columns}
                rows={rows}
                pageSize={20}
                searchable
                placeholder={tCommon('search')}
                isLoading={isLoading}
                emptyMessage={emptyMessage}
            />
        </Div>
    );
}
