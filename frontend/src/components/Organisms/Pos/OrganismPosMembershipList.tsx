'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import PosSubscriptionReminderModal from '@/components/Modals/PosSubscriptionReminderModal/PosSubscriptionReminderModal';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import PosPhotoCell from '@/components/Organisms/Pos/PosPhotoCell';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Label from '@/components/Primitives/Label/Label';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import {
    EBadgeSize,
    EBadgeType,
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import {
    daysUntil,
    fetchSubscriptions,
    formatPosDate,
    formatSubscriptionNumber,
    remindSubscription,
    SUBSCRIPTION_EXPIRING_DAYS,
    type Subscription,
} from '@/lib/pos-api';

const PER_PAGE = 20;
const ENDED_COUNT = 3;

/** Long names and plan titles wrap instead of widening the table into a sideways scroll. */
const WRAP_CELL = '[&_*]:whitespace-normal!';

function urgency(daysLeft: number): EBadgeType {
    if (daysLeft <= 2) return EBadgeType.error;
    return daysLeft <= SUBSCRIPTION_EXPIRING_DAYS ? EBadgeType.warning : EBadgeType.success;
}

/** Memberships in progress, the first to end at the top. */
export default function OrganismPosMembershipList() {
    const t = useTranslations('pos.memberships');
    const tDashboard = useTranslations('pos.dashboard');
    const tCommon = useTranslations('common');
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [page, setPage] = useState(1);
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const [reminding, setReminding] = useState<Subscription | null>(null);
    const { openModal, modalPortal } = useModal({ closeCallBack: () => setReminding(null) });

    const remind = useMutation({
        mutationFn: (id: string) => remindSubscription(id),
        onSuccess: (res) => {
            void queryClient.invalidateQueries({ queryKey: ['pos-memberships-current'] });
            void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
            openToast(tCommon('success'), tDashboard('remindSuccess', { email: res.email }), {
                type: EToastType.SUCCESS,
            });
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), error.message || tDashboard('remindError'), { type: EToastType.ERROR }),
    });

    const { data, isLoading, isPlaceholderData, isError, refetch } = useQuery({
        queryKey: ['pos-memberships-current', page, debouncedSearch],
        queryFn: () =>
            fetchSubscriptions({ current: true, page, perPage: PER_PAGE, search: debouncedSearch || undefined }),
        placeholderData: keepPreviousData,
        // The till stays open all day: don't show yesterday's list when the panel is opened again.
        refetchOnMount: 'always',
    });

    const ended = useQuery({
        queryKey: ['pos-memberships-ended'],
        queryFn: () => fetchSubscriptions({ ended: true, page: 1, perPage: ENDED_COUNT }),
        refetchOnMount: 'always',
    });

    const columns = useMemo(
        (): ITableColumn<Subscription>[] => [
            {
                headerElement: {
                    value: 'photo',
                    label: t('photo'),
                    mobile: 'secondary',
                    // Initials stand in for a client who has no photo.
                    render: (_: unknown, row: Subscription) => (
                        <PosPhotoCell
                            firstName={row.client.firstName}
                            lastName={row.client.lastName}
                            imageUrl={row.client.user?.imageUrl}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: tCommon('name'),
                    mobile: 'primary',
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell
                            mainText={`${row.client.firstName} ${row.client.lastName}`}
                            supportingText={row.client.phone || undefined}
                            cellClassName={WRAP_CELL}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'productName',
                    label: t('plan'),
                    mobile: 'secondary',
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell
                            mainText={row.productName}
                            supportingText={formatSubscriptionNumber(row.number)}
                            cellClassName={WRAP_CELL}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'endDate',
                    label: t('ends'),
                    mobile: 'secondary',
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell mainText={formatPosDate(row.endDate)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'daysLeft',
                    label: t('remaining'),
                    mobile: 'primary',
                    render: (_: unknown, row: Subscription) => {
                        const daysLeft = daysUntil(row.endDate);
                        const renewed = row.renewal?.status === 'ACTIVE';
                        return (
                            <Div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap py-1 laptop:px-4 laptop:py-3">
                                <Badge
                                    id={`membership-left-${row.id}`}
                                    text={
                                        daysLeft === 0
                                            ? tDashboard('endsToday')
                                            : tDashboard('daysLeft', { count: daysLeft })
                                    }
                                    type={renewed ? EBadgeType.success : urgency(daysLeft)}
                                    size={EBadgeSize.small}
                                />
                                {renewed ? (
                                    <Badge
                                        id={`membership-renewed-${row.id}`}
                                        text={t('renewed')}
                                        type={EBadgeType.success}
                                        size={EBadgeSize.small}
                                    />
                                ) : null}
                            </Div>
                        );
                    },
                },
            },
            {
                headerElement: {
                    value: 'reminder',
                    label: t('reminder'),
                    mobile: 'primary',
                    render: (_: unknown, row: Subscription) => (
                        <Div className="flex whitespace-nowrap py-1 laptop:px-4 laptop:py-2">
                            {row.remindedAt ? (
                                <Badge
                                    id={`membership-reminded-${row.id}`}
                                    text={tDashboard('reminded')}
                                    type={EBadgeType.success}
                                    size={EBadgeSize.small}
                                />
                            ) : row.renewal?.status === 'ACTIVE' ? (
                                '—'
                            ) : (
                                <Button
                                    id={`membership-remind-${row.id}`}
                                    type={EButtonType.secondary}
                                    size={EButtonSize.small}
                                    icon={{ name: IconComponentsEnum.bell, size: ESize.xs, color: 'text-primary-500' }}
                                    iconPosition="left"
                                    text={tDashboard('remind')}
                                    onClick={() => {
                                        setReminding(row);
                                        openModal();
                                    }}
                                />
                            )}
                        </Div>
                    ),
                },
            },
        ],
        // openModal is a new function on every render but always does the same thing.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [t, tCommon, tDashboard],
    );

    const endedRows = (ended.data?.data ?? []).slice(0, ENDED_COUNT);

    // The wrapper keeps the card at its full height: placed directly in the drawer it is squeezed to
    // the screen and its last rows are cut off instead of scrolling.
    return (
        <Div>
            {reminding &&
                modalPortal(
                    <PosSubscriptionReminderModal
                        subscription={reminding}
                        daysLeft={daysUntil(reminding.endDate)}
                        onSubmit={async () => {
                            await remind.mutateAsync(reminding.id);
                        }}
                        isLoading={remind.isPending}
                    />,
                )}
            {/* Secondary: a compact reference list, quieter than the memberships in progress below. */}
            <Label as="h3" variant={EVariantLabel.bodySmall} color="text-gray-500" className="mb-1.5 block text-xs! font-semibold! uppercase tracking-wide">
                {t('endedTitle')}
            </Label>
            {ended.isError ? <ErrorState onRetry={() => void ended.refetch()} className="mb-2" /> : null}
            <ul className="overflow-hidden rounded-xl border border-gray-200 bg-white opacity-90">
                {ended.isLoading ? (
                    <li className="px-4 py-3">
                        <Spinner size={ESize.sm} color="text-primary-500" />
                    </li>
                ) : endedRows.length === 0 ? (
                    <li className="px-4 py-3 text-sm text-gray-500">{t('endedEmpty')}</li>
                ) : (
                    endedRows.map((row) => {
                        const renewed = row.renewal?.status === 'ACTIVE';
                        return (
                            <li
                                key={row.id}
                                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0 border-b border-gray-100 px-3 py-1 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)_auto_auto]"
                            >
                                <EspaceAvatar
                                    firstName={row.client.firstName}
                                    lastName={row.client.lastName}
                                    imageUrl={row.client.user?.imageUrl}
                                    size="sm"
                                    className="size-6 row-span-2 text-[10px] sm:row-span-1"
                                />
                                <span className="truncate text-[13px] font-medium text-gray-900">
                                    {row.client.firstName} {row.client.lastName}
                                </span>
                                <span className="order-last col-span-2 col-start-2 truncate text-xs text-gray-500 sm:order-none sm:col-span-1 sm:col-start-auto sm:text-[13px] sm:text-gray-700">
                                    {row.productName}
                                </span>
                                <span className="hidden text-[13px] tabular-nums text-gray-700 sm:block">
                                    {formatPosDate(row.endDate)}
                                </span>
                                <span
                                    id={`membership-ended-${row.id}`}
                                    className={`rounded-full px-2 py-px text-[11px] font-semibold text-white ${
                                        renewed ? 'bg-solid-success' : 'bg-solid-danger'
                                    }`}
                                >
                                    {renewed ? t('renewed') : t('endedBadge')}
                                </span>
                            </li>
                        );
                    })
                )}
            </ul>
            {/* Main section: bigger heading and room, with the count of memberships in progress. */}
            <Div className="mt-6 mb-3 flex items-center gap-3 border-t border-gray-100 pt-5">
                <Label as="h2" variant={EVariantLabel.h4} color="text-gray-900" className="block">
                    {t('title')}
                </Label>
                {data?.meta?.total != null ? (
                    <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-primary-700">
                        {data.meta.total}
                    </span>
                ) : null}
            </Div>
            {isError ? <ErrorState onRetry={() => void refetch()} className="mb-3" /> : null}
            <OrganismTable<Subscription>
                columns={columns}
                rows={data?.data ?? []}
                pageSize={PER_PAGE}
                searchable
                searchValue={search}
                onSearchChange={(value) => {
                    setSearch(value);
                    setPage(1);
                }}
                placeholder={tCommon('search')}
                getRowClassName={(row) => {
                    if (row.renewal?.status === 'ACTIVE') return undefined;
                    const daysLeft = daysUntil(row.endDate);
                    if (daysLeft <= 2) return 'bg-danger-50/50';
                    return daysLeft <= SUBSCRIPTION_EXPIRING_DAYS ? 'bg-warning-50/50' : undefined;
                }}
                isLoading={isLoading}
                isRefreshing={isPlaceholderData}
                emptyMessage={t('empty')}
                page={page}
                totalRows={data?.meta?.total ?? 0}
                onPageChange={setPage}
            />
        </Div>
    );
}
