'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import Div from '@/components/Primitives/Div/Div';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { Routes } from '@/lib/routes';
import {
    fetchDeletedReservations,
    hardDeleteReservation,
    restoreReservation,
    bookerName,
    formatMoney,
    type ReservationRecord,
} from '@/lib/reservation-api';
import { mapReservationConflictMessage } from '@/lib/reservation-conflicts';
import {
    fetchDeletedProfessors,
    hardDeleteProfessor,
    restoreProfessor,
    type ProfessorRecord,
} from '@/lib/professor-api';
import {
    fetchDeletedRooms,
    hardDeleteRoom,
    restoreRoom,
    type RoomRecord,
} from '@/lib/room-api';
import {
    fetchDeletedCreditClients,
    hardDeleteCreditClient,
    restoreCreditClient,
    type CreditClientListItem,
} from '@/lib/credit-api';
import {
    fetchDeletedPosProducts,
    hardDeletePosProduct,
    restorePosProduct,
    type PosProduct,
    fetchDeletedInvoices,
    hardDeleteInvoice,
    restoreInvoice,
    type Invoice,
    fetchDeletedSaleOrders,
    hardDeleteSaleOrder,
    restoreSaleOrder,
    type SaleOrder,
    fetchDeletedSubscriptions,
    hardDeleteSubscription,
    restoreSubscription,
    type Subscription,
} from '@/lib/pos-api';
import {
    fetchDeletedNewsletters,
    hardDeleteNewsletter,
    restoreNewsletter,
    type NewsletterRecord,
} from '@/lib/newsletter-api';
import {
    ITableAction,
    ITableColumn,
} from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { EBadgeSize, EBadgeType, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import Badge from '@/components/Primitives/Badge/Badge';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { INVOICE_STATUS_BADGE, SALE_STATUS_BADGE, SUBSCRIPTION_STATUS_BADGE } from '@/lib/pos-documents';
import { formatDateNumeric, formatDateTimeNumeric } from '@/lib/format';

type BinTab =
    | 'reservations'
    | 'professors'
    | 'rooms'
    | 'clients'
    | 'products'
    | 'invoices'
    | 'quotes'
    | 'subscriptions'
    | 'newsletters';

type ConfirmStateType =
    | 'restore-reservation'
    | 'hard-reservation'
    | 'restore-professor'
    | 'hard-professor'
    | 'restore-room'
    | 'hard-room'
    | 'restore-client'
    | 'hard-client'
    | 'restore-product'
    | 'hard-product'
    | 'restore-invoice'
    | 'hard-invoice'
    | 'restore-quote'
    | 'hard-quote'
    | 'restore-subscription'
    | 'hard-subscription'
    | 'restore-newsletter'
    | 'hard-newsletter';

type ConfirmState = { type: ConfirmStateType; id: string; name: string } | null;

// The deleted records have no common name field, so take the first one that identifies the row.
function recordName(row: object): string {
    const record = row as Record<string, unknown>;
    // A booking is told by its room and day; a subscription by its number and client.
    const room = record.room as { name?: string } | undefined;
    if (room?.name && typeof record.startAt === 'string') {
        return `${room.name} · ${formatDateNumeric(record.startAt)}`;
    }
    const client = record.client as { name?: string; firstName?: string; lastName?: string } | undefined;
    if (client && record.number) {
        const owner = client.name || [client.firstName, client.lastName].filter(Boolean).join(' ');
        return owner ? `#${record.number} · ${owner}` : `#${record.number}`;
    }
    const person = [record.firstName, record.lastName].filter(Boolean).join(' ');
    const found = person || record.name || record.title || record.subject || record.displayNumber || record.productName;
    if (found) return String(found);
    return record.number ? `#${record.number}` : '';
}

type DeletedReservation = ReservationRecord & { deletedAt?: string | null };
type DeletedProfessor = ProfessorRecord & { deletedAt?: string | null };

function formatDateTime(value?: string | null): string {
    if (!value) return '—';
    return formatDateTimeNumeric(value);
}

function formatDateOnly(value?: string | null): string {
    if (!value) return '—';
    return formatDateNumeric(value);
}

/** The recycle bin (the History page puts it under a tab). */
export default function RecycleBinView() {
    const t = useTranslations('admin.recycleBin');
    const tCommon = useTranslations('common');
    const tPay = useTranslations('admin.reservations');
    const tProducts = useTranslations('pos.products');
    const tInvoices = useTranslations('pos.invoices');
    const tSales = useTranslations('pos.sales');
    const tSubscriptions = useTranslations('pos.subscriptions');
    const tNewsletters = useTranslations('pos.newsletters');
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    const [tab, setTab] = useState<BinTab>('reservations');
    const [page, setPage] = useState(1);
    const [searchInput, setSearchInput] = useState('');
    const search = useDebouncedValue(searchInput.trim()) || undefined;
    const onSearch = (value: string) => {
        setSearchInput(value);
        setPage(1);
    };
    const [confirmState, setConfirmState] = useState<ConfirmState>(null);
    const { openModal, closeModal, modalPortal } = useModal({
        closeCallBack: () => setConfirmState(null),
    });

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Calendar);
    }, [isAdmin, router]);

    // Queries
    const reservationsQuery = useQuery({
        queryKey: ['recycle-bin-reservations', page, search],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedReservations({
                search,
                page,
                perPage: 20,
                sortBy: 'deletedAt',
                sortOrder: 'desc',
            }),
        enabled: isAdmin && tab === 'reservations',
    });

    const professorsQuery = useQuery({
        queryKey: ['recycle-bin-professors', page, search],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedProfessors({
                search,
                page,
                perPage: 20,
                sortBy: 'deletedAt',
                sortOrder: 'desc',
            }),
        enabled: isAdmin && tab === 'professors',
    });

    const roomsQuery = useQuery({
        queryKey: ['recycle-bin-rooms', page, search],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedRooms({
                search,
                page,
                perPage: 20,
                sortBy: 'deletedAt',
                sortOrder: 'desc',
            }),
        enabled: isAdmin && tab === 'rooms',
    });

    const clientsQuery = useQuery({
        queryKey: ['recycle-bin-clients', page, search],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedCreditClients({
                search,
                page,
                perPage: 20,
                sortBy: 'deletedAt',
                sortOrder: 'desc',
            }),
        enabled: isAdmin && tab === 'clients',
    });

    const productsQuery = useQuery({
        queryKey: ['recycle-bin-products', page, search],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedPosProducts({
                search,
                page,
                perPage: 20,
                sortBy: 'deletedAt',
                sortOrder: 'desc',
            }),
        enabled: isAdmin && tab === 'products',
    });

    const invoicesQuery = useQuery({
        queryKey: ['recycle-bin-invoices', page],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedInvoices({
                page,
                perPage: 20,
            }),
        enabled: isAdmin && tab === 'invoices',
    });

    const quotesQuery = useQuery({
        queryKey: ['recycle-bin-quotes', page],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedSaleOrders({
                page,
                perPage: 20,
            }),
        enabled: isAdmin && tab === 'quotes',
    });

    const subscriptionsQuery = useQuery({
        queryKey: ['recycle-bin-subscriptions', page],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedSubscriptions({
                page,
                perPage: 20,
            }),
        enabled: isAdmin && tab === 'subscriptions',
    });

    const newslettersQuery = useQuery({
        queryKey: ['recycle-bin-newsletters', page, search],
        placeholderData: keepPreviousData,
        queryFn: () =>
            fetchDeletedNewsletters({
                search,
                page,
                perPage: 20,
            }),
        enabled: isAdmin && tab === 'newsletters',
    });

    // Helper to build mutations
    const useItemMutations = (
        entityKey: string,
        relatedKeys: string[],
        restoreFn: (id: string) => Promise<unknown>,
        hardDeleteFn: (id: string) => Promise<unknown>,
        conflictHandler?: (err: Error) => string,
    ) => {
        const restoreMutation = useMutation({
            mutationFn: restoreFn,
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: [entityKey] });
                relatedKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
                openToast(tCommon('success'), t('restored'), { type: EToastType.SUCCESS });
                setConfirmState(null);
                closeModal();
            },
            onError: (error: Error) => {
                const message = conflictHandler ? conflictHandler(error) : error.message;
                openToast(tCommon('error'), message, { type: EToastType.ERROR });
            },
        });

        const hardMutation = useMutation({
            mutationFn: hardDeleteFn,
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: [entityKey] });
                relatedKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
                openToast(tCommon('success'), t('hardDeleted'), { type: EToastType.SUCCESS });
                setConfirmState(null);
                closeModal();
            },
            onError: (error: Error) => {
                const message = conflictHandler ? conflictHandler(error) : error.message;
                openToast(tCommon('error'), message, { type: EToastType.ERROR });
            },
        });

        return { restoreMutation, hardMutation };
    };

    const { restoreMutation: restoreReservationMutation, hardMutation: hardReservationMutation } =
        useItemMutations(
            'recycle-bin-reservations',
            ['reservations', 'calendar'],
            restoreReservation,
            hardDeleteReservation,
            (err) => mapReservationConflictMessage(err.message, tPay),
        );

    const { restoreMutation: restoreProfessorMutation, hardMutation: hardProfessorMutation } =
        useItemMutations(
            'recycle-bin-professors',
            ['professors', 'professors-options'],
            restoreProfessor,
            hardDeleteProfessor,
        );

    const { restoreMutation: restoreRoomMutation, hardMutation: hardRoomMutation } =
        useItemMutations(
            'recycle-bin-rooms',
            ['rooms', 'rooms-options'],
            restoreRoom,
            hardDeleteRoom,
        );

    const { restoreMutation: restoreClientMutation, hardMutation: hardClientMutation } =
        useItemMutations(
            'recycle-bin-clients',
            ['credit-clients', 'credit-client', 'clients-options'],
            restoreCreditClient,
            hardDeleteCreditClient,
        );

    const { restoreMutation: restoreProductMutation, hardMutation: hardProductMutation } =
        useItemMutations(
            'recycle-bin-products',
            ['pos-products', 'pos-catalog'],
            restorePosProduct,
            hardDeletePosProduct,
        );

    const { restoreMutation: restoreInvoiceMutation, hardMutation: hardInvoiceMutation } =
        useItemMutations(
            'recycle-bin-invoices',
            ['pos-invoices'],
            restoreInvoice,
            hardDeleteInvoice,
        );

    const { restoreMutation: restoreQuoteMutation, hardMutation: hardQuoteMutation } =
        useItemMutations(
            'recycle-bin-quotes',
            ['pos-sale-orders'],
            restoreSaleOrder,
            hardDeleteSaleOrder,
        );

    const { restoreMutation: restoreSubscriptionMutation, hardMutation: hardSubscriptionMutation } =
        useItemMutations(
            'recycle-bin-subscriptions',
            ['pos-subscriptions'],
            restoreSubscription,
            hardDeleteSubscription,
        );

    const { restoreMutation: restoreNewsletterMutation, hardMutation: hardNewsletterMutation } =
        useItemMutations(
            'recycle-bin-newsletters',
            ['newsletters'],
            restoreNewsletter,
            hardDeleteNewsletter,
        );

    const tabOptions = useMemo(
        () => [
            { value: 'reservations', label: t('tabs.reservations') },
            { value: 'professors', label: t('tabs.professors') },
            { value: 'rooms', label: t('tabs.rooms') },
            { value: 'clients', label: t('tabs.clients') },
            { value: 'products', label: t('tabs.products') },
            { value: 'invoices', label: t('tabs.invoices') },
            { value: 'quotes', label: t('tabs.quotes') },
            { value: 'subscriptions', label: t('tabs.subscriptions') },
            { value: 'newsletters', label: t('tabs.newsletters') },
        ],
        [t],
    );

    // Columns
    const reservationColumns = useMemo(
        (): ITableColumn<DeletedReservation>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: DeletedReservation) => (
                        <OrganismTable.Cell
                            mainText={formatDateTime(row.deletedAt ?? row.updatedAt)}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'room',
                    label: tPay('room'),
                    mobile: 'primary',
                    render: (_: unknown, row: DeletedReservation) => (
                        <OrganismTable.Cell mainText={row.room?.name ?? '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'professor',
                    label: tPay('professor'),
                    mobile: 'primary',
                    render: (_: unknown, row: DeletedReservation) => (
                        <OrganismTable.Cell
                            mainText={
                                bookerName(row) || '—'
                            }
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'startAt',
                    label: tPay('startAt'),
                    mobile: 'primary',
                    render: (_: unknown, row: DeletedReservation) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.startAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'price',
                    label: tPay('price'),
                    render: (_: unknown, row: DeletedReservation) => (
                        <OrganismTable.Cell mainText={formatMoney(row.price)} />
                    ),
                },
            },
        ],
        [t, tPay],
    );

    const professorColumns = useMemo(
        (): ITableColumn<DeletedProfessor>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: DeletedProfessor) => (
                        <OrganismTable.Cell
                            mainText={formatDateTime(row.deletedAt ?? row.updatedAt)}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'name',
                    label: t('columns.name'),
                    mobile: 'primary',
                    render: (_: unknown, row: DeletedProfessor) => (
                        <OrganismTable.Cell
                            mainText={`${row.firstName} ${row.lastName}`.trim()}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'email',
                    label: tCommon('email'),
                    render: (_: unknown, row: DeletedProfessor) => (
                        <OrganismTable.Cell mainText={row.email ?? '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'specialty',
                    label: t('columns.specialty'),
                    render: (_: unknown, row: DeletedProfessor) => (
                        <OrganismTable.Cell mainText={row.specialty ?? '—'} />
                    ),
                },
            },
        ],
        [t, tCommon],
    );

    const roomColumns = useMemo(
        (): ITableColumn<RoomRecord>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt ?? row.updatedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'name',
                    label: t('columns.name'),
                    mobile: 'primary',
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell mainText={row.name} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'capacity',
                    label: t('columns.capacity'),
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell mainText={String(row.capacity)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'pricePerHour',
                    label: t('columns.pricePerHour'),
                    render: (_: unknown, row: RoomRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.pricePerHour)} />
                    ),
                },
            },
        ],
        [t],
    );

    const clientColumns = useMemo(
        (): ITableColumn<CreditClientListItem>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt ?? row.updatedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'name',
                    label: t('columns.name'),
                    mobile: 'primary',
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell mainText={`${row.firstName} ${row.lastName}`.trim()} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'phone',
                    label: t('columns.phone'),
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell mainText={row.phone ?? '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'email',
                    label: t('columns.email'),
                    render: (_: unknown, row: CreditClientListItem) => (
                        <OrganismTable.Cell mainText={row.email ?? '—'} />
                    ),
                },
            },
        ],
        [t],
    );

    const productColumns = useMemo(
        (): ITableColumn<PosProduct>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: PosProduct) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'name',
                    label: t('columns.name'),
                    mobile: 'primary',
                    render: (_: unknown, row: PosProduct) => (
                        <OrganismTable.Cell mainText={row.name} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'category',
                    label: t('columns.category'),
                    render: (_: unknown, row: PosProduct) => (
                        <OrganismTable.Cell mainText={row.category?.name ?? '—'} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'price',
                    label: t('columns.price'),
                    render: (_: unknown, row: PosProduct) => (
                        <OrganismTable.Cell mainText={formatMoney(row.price)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'type',
                    label: t('columns.type'),
                    render: (_: unknown, row: PosProduct) => (
                        <OrganismTable.Cell
                            mainText={row.type === 'STOCKABLE' ? tProducts('typeStockable') : tProducts('typeConsumable')}
                        />
                    ),
                },
            },
        ],
        [t, tProducts],
    );

    const invoiceColumns = useMemo(
        (): ITableColumn<Invoice>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'number',
                    label: t('columns.number'),
                    mobile: 'primary',
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell mainText={row.displayNumber || (row.sequence ? `#${row.sequence}` : '—')} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'type',
                    label: t('columns.type'),
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell mainText={tInvoices(`type${row.type}`)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('columns.client'),
                    mobile: 'title',
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell
                            mainText={row.client ? `${row.client.firstName} ${row.client.lastName}` : '—'}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'total',
                    label: t('columns.total'),
                    render: (_: unknown, row: Invoice) => (
                        <OrganismTable.Cell mainText={formatMoney(row.total)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('columns.status'),
                    render: (_: unknown, row: Invoice) => (
                        <Badge
                            id={`bin-invoice-${row.id}`}
                            text={tInvoices(`status${row.status}`)}
                            type={INVOICE_STATUS_BADGE[row.status]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t, tInvoices],
    );

    const quoteColumns = useMemo(
        (): ITableColumn<SaleOrder>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'number',
                    label: t('columns.number'),
                    mobile: 'primary',
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell mainText={`#${row.number}`} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('columns.client'),
                    mobile: 'title',
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell
                            mainText={row.client ? `${row.client.firstName} ${row.client.lastName}` : '—'}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'total',
                    label: t('columns.total'),
                    render: (_: unknown, row: SaleOrder) => (
                        <OrganismTable.Cell mainText={formatMoney(row.total)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('columns.status'),
                    render: (_: unknown, row: SaleOrder) => (
                        <Badge
                            id={`bin-quote-${row.id}`}
                            text={tSales(`status${row.status}`)}
                            type={SALE_STATUS_BADGE[row.status]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t, tSales],
    );

    const subscriptionColumns = useMemo(
        (): ITableColumn<Subscription>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'number',
                    label: t('columns.number'),
                    mobile: 'primary',
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell mainText={`#${row.number}`} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'productName',
                    label: t('columns.name'),
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell mainText={row.productName} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'client',
                    label: t('columns.client'),
                    mobile: 'title',
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell
                            mainText={row.client ? `${row.client.firstName} ${row.client.lastName}` : '—'}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'period',
                    label: t('columns.period'),
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell
                            mainText={`${formatDateOnly(row.startDate)} - ${formatDateOnly(row.endDate)}`}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'total',
                    label: t('columns.total'),
                    render: (_: unknown, row: Subscription) => (
                        <OrganismTable.Cell mainText={formatMoney(row.total)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('columns.status'),
                    render: (_: unknown, row: Subscription) => (
                        <Badge
                            id={`bin-subscription-${row.id}`}
                            text={tSubscriptions(`status${row.status}`)}
                            type={SUBSCRIPTION_STATUS_BADGE[row.status]}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t, tSubscriptions],
    );

    const newsletterColumns = useMemo(
        (): ITableColumn<NewsletterRecord>[] => [
            {
                headerElement: {
                    value: 'deletedAt',
                    label: t('columns.deletedAt'),
                    render: (_: unknown, row: NewsletterRecord) => (
                        <OrganismTable.Cell mainText={formatDateTime(row.deletedAt)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'subject',
                    label: t('columns.subject'),
                    mobile: 'primary',
                    render: (_: unknown, row: NewsletterRecord) => (
                        <OrganismTable.Cell mainText={row.subject} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'category',
                    label: t('columns.type'),
                    render: (_: unknown, row: NewsletterRecord) => (
                        <OrganismTable.Cell mainText={tNewsletters(`category_${row.category}`)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'audience',
                    label: t('columns.audience'),
                    render: (_: unknown, row: NewsletterRecord) => (
                        <OrganismTable.Cell mainText={tNewsletters(`audience_${row.audience}`)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: t('columns.status'),
                    render: (_: unknown, row: NewsletterRecord) => (
                        <Badge
                            id={`bin-newsletter-${row.id}`}
                            text={tNewsletters(`status_${row.status}`)}
                            type={row.status === 'SENT' ? EBadgeType.success : row.status === 'FAILED' ? EBadgeType.error : EBadgeType.primary}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t, tNewsletters],
    );

    // Generic Action Generator
    const createActions = <T extends { id: string }>(
        restoreType: ConfirmStateType,
        hardType: ConfirmStateType,
    ): ITableAction<T>[] => [
        {
            label: t('restore'),
            iconName: IconComponentsEnum.check,
            onClick: (row) => {
                setConfirmState({ type: restoreType, id: row.id, name: recordName(row) });
                openModal();
            },
        },
        {
            label: t('hardDelete'),
            iconName: IconComponentsEnum.trash,
            onClick: (row) => {
                setConfirmState({ type: hardType, id: row.id, name: recordName(row) });
                openModal();
            },
        },
    ];

    const reservationActions = useMemo(
        () => createActions<DeletedReservation>('restore-reservation', 'hard-reservation'),
        [openModal, t],
    );

    const professorActions = useMemo(
        () => createActions<DeletedProfessor>('restore-professor', 'hard-professor'),
        [openModal, t],
    );

    const roomActions = useMemo(
        () => createActions<RoomRecord>('restore-room', 'hard-room'),
        [openModal, t],
    );

    const clientActions = useMemo(
        () => createActions<CreditClientListItem>('restore-client', 'hard-client'),
        [openModal, t],
    );

    const productActions = useMemo(
        () => createActions<PosProduct>('restore-product', 'hard-product'),
        [openModal, t],
    );

    const invoiceActions = useMemo(
        () => createActions<Invoice>('restore-invoice', 'hard-invoice'),
        [openModal, t],
    );

    const quoteActions = useMemo(
        () => createActions<SaleOrder>('restore-quote', 'hard-quote'),
        [openModal, t],
    );

    const subscriptionActions = useMemo(
        () => createActions<Subscription>('restore-subscription', 'hard-subscription'),
        [openModal, t],
    );

    const newsletterActions = useMemo(
        () => createActions<NewsletterRecord>('restore-newsletter', 'hard-newsletter'),
        [openModal, t],
    );

    const isConfirmLoading =
        restoreReservationMutation.isPending ||
        hardReservationMutation.isPending ||
        restoreProfessorMutation.isPending ||
        hardProfessorMutation.isPending ||
        restoreRoomMutation.isPending ||
        hardRoomMutation.isPending ||
        restoreClientMutation.isPending ||
        hardClientMutation.isPending ||
        restoreProductMutation.isPending ||
        hardProductMutation.isPending ||
        restoreInvoiceMutation.isPending ||
        hardInvoiceMutation.isPending ||
        restoreQuoteMutation.isPending ||
        hardQuoteMutation.isPending ||
        restoreSubscriptionMutation.isPending ||
        hardSubscriptionMutation.isPending ||
        restoreNewsletterMutation.isPending ||
        hardNewsletterMutation.isPending;

    const isRestore = Boolean(confirmState?.type.startsWith('restore'));

    if (!isAdmin) return null;

    return (
        <>
            {modalPortal(
                confirmState ? (
                    <ConfirmationModal
                        title={isRestore ? t('restore') : t('hardDelete')}
                        description={
                            isRestore ? t('confirmRestore') : t('confirmHardDelete')
                        }
                        submitBtnText={isRestore ? t('restore') : t('hardDelete')}
                        cancelBtnText={tCommon('cancel')}
                        isLoading={isConfirmLoading}
                        danger={!isRestore}
                        itemName={confirmState?.name}
                        icon={isRestore ? IconComponentsEnum.check : IconComponentsEnum.trash}
                        iconBgColor={isRestore ? 'bg-success-100' : 'bg-danger-100'}
                        iconColor={isRestore ? 'text-success-700' : 'text-danger-600'}
                        onSubmit={() => {
                            if (!confirmState) return;
                            switch (confirmState.type) {
                                case 'restore-reservation':
                                    restoreReservationMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-reservation':
                                    hardReservationMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-professor':
                                    restoreProfessorMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-professor':
                                    hardProfessorMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-room':
                                    restoreRoomMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-room':
                                    hardRoomMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-client':
                                    restoreClientMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-client':
                                    hardClientMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-product':
                                    restoreProductMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-product':
                                    hardProductMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-invoice':
                                    restoreInvoiceMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-invoice':
                                    hardInvoiceMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-quote':
                                    restoreQuoteMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-quote':
                                    hardQuoteMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-subscription':
                                    restoreSubscriptionMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-subscription':
                                    hardSubscriptionMutation.mutate(confirmState.id);
                                    break;
                                case 'restore-newsletter':
                                    restoreNewsletterMutation.mutate(confirmState.id);
                                    break;
                                case 'hard-newsletter':
                                    hardNewsletterMutation.mutate(confirmState.id);
                                    break;
                            }
                        }}
                    />
                ) : null,
            )}
            <Div className="space-y-4">
                        <Tabs
                            options={tabOptions}
                            value={tab}
                            onChange={(value) => {
                                setTab(value as BinTab);
                                setSearchInput('');
                                setPage(1);
                            }}
                            variant="pills"
                        />
                        {tab === 'reservations' && (
                            <OrganismTable<DeletedReservation>
                                columns={reservationColumns}
                                rows={reservationsQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={reservationsQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={reservationActions}
                                isLoading={reservationsQuery.isLoading}
                                isRefreshing={reservationsQuery.isPlaceholderData}
                                searchValue={searchInput}
                                onSearchChange={onSearch}
                                emptyMessage={t('emptyReservations')}
                            />
                        )}
                        {tab === 'professors' && (
                            <OrganismTable<DeletedProfessor>
                                columns={professorColumns}
                                rows={professorsQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={professorsQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={professorActions}
                                isLoading={professorsQuery.isLoading}
                                isRefreshing={professorsQuery.isPlaceholderData}
                                searchValue={searchInput}
                                onSearchChange={onSearch}
                                emptyMessage={t('emptyProfessors')}
                            />
                        )}
                        {tab === 'rooms' && (
                            <OrganismTable<RoomRecord>
                                columns={roomColumns}
                                rows={roomsQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={roomsQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={roomActions}
                                isLoading={roomsQuery.isLoading}
                                isRefreshing={roomsQuery.isPlaceholderData}
                                searchValue={searchInput}
                                onSearchChange={onSearch}
                                emptyMessage={t('emptyRooms')}
                            />
                        )}
                        {tab === 'clients' && (
                            <OrganismTable<CreditClientListItem>
                                columns={clientColumns}
                                rows={clientsQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={clientsQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={clientActions}
                                isLoading={clientsQuery.isLoading}
                                isRefreshing={clientsQuery.isPlaceholderData}
                                searchValue={searchInput}
                                onSearchChange={onSearch}
                                emptyMessage={t('emptyClients')}
                            />
                        )}
                        {tab === 'products' && (
                            <OrganismTable<PosProduct>
                                columns={productColumns}
                                rows={productsQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={productsQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={productActions}
                                isLoading={productsQuery.isLoading}
                                isRefreshing={productsQuery.isPlaceholderData}
                                searchValue={searchInput}
                                onSearchChange={onSearch}
                                emptyMessage={t('emptyProducts')}
                            />
                        )}
                        {tab === 'invoices' && (
                            <OrganismTable<Invoice>
                                columns={invoiceColumns}
                                rows={invoicesQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={invoicesQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={invoiceActions}
                                isLoading={invoicesQuery.isLoading}
                                isRefreshing={invoicesQuery.isPlaceholderData}
                                searchable={false}
                                emptyMessage={t('emptyInvoices')}
                            />
                        )}
                        {tab === 'quotes' && (
                            <OrganismTable<SaleOrder>
                                columns={quoteColumns}
                                rows={quotesQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={quotesQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={quoteActions}
                                isLoading={quotesQuery.isLoading}
                                isRefreshing={quotesQuery.isPlaceholderData}
                                searchable={false}
                                emptyMessage={t('emptyQuotes')}
                            />
                        )}
                        {tab === 'subscriptions' && (
                            <OrganismTable<Subscription>
                                columns={subscriptionColumns}
                                rows={subscriptionsQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={subscriptionsQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={subscriptionActions}
                                isLoading={subscriptionsQuery.isLoading}
                                isRefreshing={subscriptionsQuery.isPlaceholderData}
                                searchable={false}
                                emptyMessage={t('emptySubscriptions')}
                            />
                        )}
                        {tab === 'newsletters' && (
                            <OrganismTable<NewsletterRecord>
                                columns={newsletterColumns}
                                rows={newslettersQuery.data?.data ?? []}
                                pageSize={20}
                                page={page}
                                totalRows={newslettersQuery.data?.meta.total ?? 0}
                                onPageChange={setPage}
                                actions={newsletterActions}
                                isLoading={newslettersQuery.isLoading}
                                isRefreshing={newslettersQuery.isPlaceholderData}
                                searchValue={searchInput}
                                onSearchChange={onSearch}
                                emptyMessage={t('emptyNewsletters')}
                            />
                        )}
            </Div>
        </>
    );
}
