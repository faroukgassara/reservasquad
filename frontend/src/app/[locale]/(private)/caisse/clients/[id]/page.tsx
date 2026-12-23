'use client';

import { useCallback, useMemo, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismTable from '@/components/Organisms/OrganismTable/OrganismTable';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import CreditClientFormModal from '@/components/Modals/CreditClientFormModal/CreditClientFormModal';
import { toClientInput, type CreditClientFormValues } from '@/components/Organisms/OrganismClientFormFields/OrganismClientFormFields';
import CreditFormModal, { type CreditFormValues } from '@/components/Modals/CreditFormModal/CreditFormModal';
import PosClientEspaceQrModal from '@/components/Modals/PosClientEspaceQrModal/PosClientEspaceQrModal';
import PosClientPasswordModal from '@/components/Modals/PosClientPasswordModal/PosClientPasswordModal';
import PosOrderDetailModal from '@/components/Modals/PosOrderDetailModal/PosOrderDetailModal';
import PosStatButton from '@/components/Organisms/Pos/PosStatButton';
import Badge from '@/components/Primitives/Badge/Badge';
import BackButton from '@/components/Primitives/BackButton/BackButton';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import FigureRow from '@/components/Primitives/FigureRow/FigureRow';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { getMediaUrl } from '@/lib/media-url';
import {
    CREDIT_ERROR_DEBT_FROM_SALE,
    CREDIT_ERROR_DEBT_REPAID,
    CREDIT_ERROR_PAYMENT_EXCEEDS,
    CREDIT_ERROR_REGISTER_PAYMENT,
    createCredit,
    deleteCredit,
    deleteCreditClient,
    deleteCreditPayment,
    fetchCreditClient,
    setClientPhoto,
    updateCreditClient,
    type CreditPaymentRecord,
    type CreditRecord,
} from '@/lib/credit-api';
import { formatMoney } from '@/lib/daily-income-api';
import { usePosSubscriptionColumns } from '@/hooks/usePosSubscriptionColumns';
import {
    fetchCurrentPosSession,
    fetchPosOrders,
    fetchSubscriptions,
    formatOrderNumber,
    formatPosDateTime,
    personName,
    toAmount,
    type PosOrder,
    type Subscription,
} from '@/lib/pos-api';
import { Routes } from '@/lib/routes';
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
import { ITableAction, ITableColumn } from '@/interfaces/Organisms/IOrganismTable/IOrganismTable';
import { formatDate, formatDateNumeric, tunisTodayKey } from '@/lib/format';

type PaymentRow = CreditPaymentRecord & { creditLabel: string };

type ClientTab = 'credits' | 'payments' | 'orders' | 'subscriptions';

type ModalState =
    | { type: 'client-form' }
    | { type: 'client-delete' }
    | { type: 'espace-qr' }
    | { type: 'password' }
    | { type: 'credit-form' }
    | { type: 'credit-delete'; credit: CreditRecord }
    | { type: 'payment-delete'; payment: PaymentRow }
    | { type: 'order'; orderId: string }
    | null;

const ORDERS_PER_PAGE = 10;
const SUBSCRIPTIONS_PER_PAGE = 10;

export default function PosClientPage() {
    const t = useTranslations('admin.credits');
    const tClients = useTranslations('pos.clients');
    const tOrders = useTranslations('pos.orders');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const params = useParams<{ id: string }>();
    const clientId = params.id;
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const [chosenTab, setTab] = useState<ClientTab | null>(null);
    const [ordersPage, setOrdersPage] = useState(1);
    const [subscriptionsPage, setSubscriptionsPage] = useState(1);
    const tSubscriptions = useTranslations('pos.subscriptions');
    const subscriptionColumns = usePosSubscriptionColumns({ withClient: false });
    const [modalState, setModalState] = useState<ModalState>(null);
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { openModal, closeModal, modalPortal } = useModal({
        closeCallBack: () => setModalState(null),
    });

    const { data: client, isLoading, isError, refetch } = useQuery({
        queryKey: ['credit-client', clientId],
        queryFn: () => fetchCreditClient(clientId),
    });

    const {
        data: orders,
        isLoading: ordersLoading,
        isError: ordersFailed,
        refetch: refetchOrders,
    } = useQuery({
        queryKey: ['pos-orders', 'client', clientId, ordersPage],
        queryFn: () => fetchPosOrders({ creditClientId: clientId, page: ordersPage, perPage: ORDERS_PER_PAGE }),
    });

    const {
        data: subscriptions,
        isLoading: subscriptionsLoading,
        isError: subscriptionsFailed,
        refetch: refetchSubscriptions,
    } = useQuery({
        queryKey: ['subscriptions', 'client', clientId, subscriptionsPage],
        queryFn: () =>
            fetchSubscriptions({ clientId, page: subscriptionsPage, perPage: SUBSCRIPTIONS_PER_PAGE }),
    });

    const { data: currentSession } = useQuery({
        queryKey: ['pos-session-current'],
        queryFn: fetchCurrentPosSession,
    });

    const open = useCallback(
        (state: NonNullable<ModalState>) => {
            setModalState(state);
            openModal();
        },
        [openModal],
    );

    const translateError = useCallback(
        (error: Error) => {
            if (error.message === CREDIT_ERROR_PAYMENT_EXCEEDS) return t('paymentExceeds');
            if (error.message === CREDIT_ERROR_REGISTER_PAYMENT) return t('registerPaymentLocked');
            if (error.message === CREDIT_ERROR_DEBT_REPAID) return t('debtRepaid');
            if (error.message === CREDIT_ERROR_DEBT_FROM_SALE) return t('debtFromSale');
            return error.message;
        },
        [t],
    );

    const onMutationError = (error: Error) =>
        openToast(tCommon('error'), translateError(error), { type: EToastType.ERROR });

    const invalidateClients = () => {
        void queryClient.invalidateQueries({ queryKey: ['credit-clients'] });
        void queryClient.invalidateQueries({ queryKey: ['credit-summary'] });
        return queryClient.invalidateQueries({ queryKey: ['credit-client', clientId] });
    };

    const onMutationSuccess = (message: string) => {
        const refreshed = invalidateClients();
        openToast(tCommon('success'), message, { type: EToastType.SUCCESS });
        closeModal();
        // Awaited by the newsletter switch, so it never shows the old value.
        return refreshed;
    };

    const updateClientMutation = useMutation({
        mutationFn: (body: Parameters<typeof updateCreditClient>[1]) => updateCreditClient(clientId, body),
        onSuccess: () => onMutationSuccess(tCommon('save')),
        onError: onMutationError,
    });

    const photoMutation = useMutation({
        mutationFn: (file: File) => setClientPhoto(clientId, file),
        onSuccess: () => {
            // The other tables show this photo too.
            for (const key of ['subscriptions', 'pos-memberships-current', 'pos-memberships-ended', 'pos-presence-today']) {
                void queryClient.invalidateQueries({ queryKey: [key] });
            }
            onMutationSuccess(tCommon('clientPhotoUpdated'));
        },
        onError: onMutationError,
    });

    const deleteClientMutation = useMutation({
        mutationFn: () => deleteCreditClient(clientId),
        onSuccess: () => {
            invalidateClients();
            openToast(tCommon('success'), tCommon('delete'), { type: EToastType.SUCCESS });
            closeModal();
            router.push(Routes.Pos.clients);
        },
        onError: onMutationError,
    });

    const invalidateProducts = () => {
        void queryClient.invalidateQueries({ queryKey: ['pos-products'] });
        void queryClient.invalidateQueries({ queryKey: ['pos-products-available'] });
        void queryClient.invalidateQueries({ queryKey: ['pos-product-stats'] });
    };

    const createCreditMutation = useMutation({
        mutationFn: createCredit,
        onSuccess: () => {
            invalidateProducts();
            onMutationSuccess(t('createCredit'));
        },
        onError: onMutationError,
    });

    const deleteCreditMutation = useMutation({
        mutationFn: deleteCredit,
        onSuccess: () => {
            invalidateProducts();
            // The pass, order or invoice behind this debt is unpaid again.
            for (const key of [
                'subscriptions', 'subscription', 'subscriptions-summary', 'sale-orders', 'sale-order', 'invoices', 'invoice',
                'pos-memberships-current', 'pos-memberships-ended',
            ]) {
                void queryClient.invalidateQueries({ queryKey: [key] });
            }
            onMutationSuccess(tCommon('delete'));
        },
        onError: onMutationError,
    });

    const deletePaymentMutation = useMutation({
        mutationFn: deleteCreditPayment,
        onSuccess: () => onMutationSuccess(tCommon('delete')),
        onError: onMutationError,
    });

    // Money owed first; most clients owe nothing and have an empty list of debts.
    const tab = chosenTab ?? (client && client.remaining > 0 ? 'credits' : 'subscriptions');
    // The page stays there when the last debt is settled.
    if (client && !chosenTab) setTab(tab);
    const history = client?.history;
    const passDay = history?.passUntil ? formatDate(history.passUntil, locale) : null;

    const credits = useMemo(() => client?.credits ?? [], [client]);
    const clientName = client ? `${client.firstName} ${client.lastName}` : '';

    const creditLabel = useCallback(
        (credit: CreditRecord) => credit.description?.trim() || t('creditOf', { date: formatDateNumeric(credit.date) }),
        [t],
    );

    const payments = useMemo(
        (): PaymentRow[] =>
            credits
                .flatMap((credit) =>
                    credit.payments.map((payment) => ({ ...payment, creditLabel: creditLabel(credit) })),
                )
                .sort((a, b) => b.date.localeCompare(a.date)),
        [creditLabel, credits],
    );

    const handleClientSubmit = async (values: CreditClientFormValues) => {
        await updateClientMutation.mutateAsync(toClientInput(values));
    };

    const handleCreditSubmit = async (values: CreditFormValues) => {
        await createCreditMutation.mutateAsync({
            clientId,
            date: values.date,
            productId: values.productId,
            quantity: values.quantity,
            description: values.description.trim() || undefined,
        });
    };

    const creditColumns = useMemo(
        (): ITableColumn<CreditRecord>[] => [
            {
                headerElement: {
                    value: 'date',
                    label: t('date'),
                    mobile: 'primary',
                    render: (_: unknown, row: CreditRecord) => (
                        <OrganismTable.Cell
                            mainText={formatDateNumeric(row.date)}
                            supportingText={row.description ?? undefined}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'amount',
                    label: t('amount'),
                    mobile: 'secondary',
                    render: (_: unknown, row: CreditRecord) => (
                        <OrganismTable.Cell mainText={formatMoney(row.totalCredit)} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'paid',
                    label: t('totalPaid'),
                    mobile: 'secondary',
                    render: (_: unknown, row: CreditRecord) => <OrganismTable.Cell mainText={formatMoney(row.totalPaid)} />,
                },
            },
            {
                headerElement: {
                    value: 'remaining',
                    label: t('remaining'),
                    mobile: 'primary',
                    render: (_: unknown, row: CreditRecord) => (
                        <Badge
                            id={`credit-remaining-${row.id}`}
                            text={row.remaining > 0 ? formatMoney(row.remaining) : t('settled')}
                            type={row.remaining > 0 ? EBadgeType.warning : EBadgeType.success}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [t],
    );

    const creditActions = useMemo(
        (): ITableAction<CreditRecord>[] | undefined =>
            isAdmin
                ? [
                      {
                          label: tCommon('delete'),
                          iconName: IconComponentsEnum.trash,
                          onClick: (row) => open({ type: 'credit-delete', credit: row }),
                      },
                  ]
                : undefined,
        [isAdmin, open, tCommon],
    );

    const paymentColumns = useMemo(
        (): ITableColumn<PaymentRow>[] => [
            {
                headerElement: {
                    value: 'date',
                    label: t('date'),
                    mobile: 'primary',
                    render: (_: unknown, row: PaymentRow) => <OrganismTable.Cell mainText={formatDateNumeric(row.date)} />,
                },
            },
            {
                headerElement: {
                    value: 'credit',
                    label: t('credit'),
                    mobile: 'secondary',
                    render: (_: unknown, row: PaymentRow) => <OrganismTable.Cell mainText={row.creditLabel} />,
                },
            },
            {
                headerElement: {
                    value: 'amount',
                    label: t('amount'),
                    mobile: 'primary',
                    render: (_: unknown, row: PaymentRow) => <OrganismTable.Cell mainText={formatMoney(row.amount)} />,
                },
            },
            {
                headerElement: {
                    value: 'note',
                    label: t('note'),
                    mobile: 'secondary',
                    render: (_: unknown, row: PaymentRow) => <OrganismTable.Cell mainText={row.note ?? '—'} />,
                },
            },
        ],
        [t],
    );

    const paymentActions = useMemo(
        (): ITableAction<PaymentRow>[] =>
            isAdmin
                ? [
                      {
                          label: tCommon('delete'),
                          iconName: IconComponentsEnum.trash,
                          onClick: (row) => open({ type: 'payment-delete', payment: row }),
                      },
                  ]
                : [],
        [isAdmin, open, tCommon],
    );

    const orderColumns = useMemo(
        (): ITableColumn<PosOrder>[] => [
            {
                headerElement: {
                    value: 'number',
                    label: tOrders('number'),
                    mobile: 'primary',
                    render: (_: unknown, row: PosOrder) => (
                        <OrganismTable.Cell
                            mainText={formatOrderNumber(row.number)}
                            supportingText={formatPosDateTime(row.createdAt)}
                        />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'cashier',
                    label: tOrders('cashier'),
                    render: (_: unknown, row: PosOrder) => <OrganismTable.Cell mainText={personName(row.cashier)} />,
                },
            },
            {
                headerElement: {
                    value: 'total',
                    label: tOrders('total'),
                    mobile: 'primary',
                    render: (_: unknown, row: PosOrder) => (
                        <OrganismTable.Cell mainText={formatMoney(toAmount(row.total))} />
                    ),
                },
            },
            {
                headerElement: {
                    value: 'status',
                    label: tOrders('status'),
                    mobile: 'primary',
                    render: (_: unknown, row: PosOrder) => (
                        <Badge
                            id={`pos-client-order-status-${row.id}`}
                            text={row.status === 'REFUND' ? tOrders('statusRefund') : tOrders('statusPaid')}
                            type={row.status === 'REFUND' ? EBadgeType.warning : EBadgeType.success}
                            size={EBadgeSize.small}
                        />
                    ),
                },
            },
        ],
        [tOrders],
    );

    const deleteConfirmation = (itemName: string, description: string, onSubmit: () => void, loading: boolean) => (
        <ConfirmationModal
            title={tCommon('delete')}
            description={description}
            submitBtnText={tCommon('delete')}
            cancelBtnText={tCommon('cancel')}
            onSubmit={onSubmit}
            isLoading={loading}
            danger
            itemName={itemName}
        />
    );

    const renderModalContent = () => {
        switch (modalState?.type) {
            case 'espace-qr':
                return <PosClientEspaceQrModal clientId={clientId} clientName={clientName} />;
            case 'password':
                return (
                    <PosClientPasswordModal
                        clientId={clientId}
                        clientName={clientName}
                        clientEmail={client?.email ?? null}
                    />
                );
            case 'client-form':
                return (
                    <CreditClientFormModal
                        client={client ?? null}
                        onSubmit={handleClientSubmit}
                        isLoading={updateClientMutation.isPending}
                    />
                );
            case 'client-delete':
                return deleteConfirmation(
                    clientName,
                    t('deleteClientConfirm'),
                    () => deleteClientMutation.mutate(),
                    deleteClientMutation.isPending,
                );
            case 'credit-form':
                return (
                    <CreditFormModal
                        clientName={clientName}
                        onSubmit={handleCreditSubmit}
                        isLoading={createCreditMutation.isPending}
                    />
                );
            case 'credit-delete':
                return deleteConfirmation(
                    `${creditLabel(modalState.credit)} · ${formatMoney(modalState.credit.amount)}`,
                    t('deleteCreditConfirm'),
                    () => deleteCreditMutation.mutate(modalState.credit.id),
                    deleteCreditMutation.isPending,
                );
            case 'payment-delete':
                return deleteConfirmation(
                    formatMoney(modalState.payment.amount),
                    t('deletePaymentConfirm'),
                    () => deletePaymentMutation.mutate(modalState.payment.id),
                    deletePaymentMutation.isPending,
                );
            case 'order':
                return <PosOrderDetailModal orderId={modalState.orderId} canRefund={!!currentSession} />;
            default:
                return null;
        }
    };

    const backButton = (
        <BackButton id="pos-client-back" onClick={() => router.push(Routes.Pos.clients)} />
    );

    const headerActions = (
        <Div className="flex gap-2">
            <Button
                id="pos-client-espace-qr"
                type={EButtonType.secondary}
                size={EButtonSize.medium}
                iconPosition="left"
                icon={{ name: IconComponentsEnum.eye, size: ESize.sm, color: 'text-primary-500' }}
                text={tClients('espaceQr.button')}
                disabled={!client}
                onClick={() => open({ type: 'espace-qr' })}
            />
            {isAdmin ? (
                <Button
                    id="pos-client-password"
                    type={EButtonType.secondary}
                    size={EButtonSize.medium}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.lock, size: ESize.sm, color: 'text-primary-500' }}
                    text={tClients('password.button')}
                    disabled={!client}
                    onClick={() => open({ type: 'password' })}
                />
            ) : null}
            <Button
                id="pos-client-edit"
                type={EButtonType.secondary}
                size={EButtonSize.medium}
                iconPosition="left"
                icon={{ name: IconComponentsEnum.edit, size: ESize.sm, color: 'text-primary-500' }}
                text={tCommon('edit')}
                disabled={!client}
                onClick={() => open({ type: 'client-form' })}
            />
            {isAdmin ? (
                <Button
                    id="pos-client-delete"
                    type={EButtonType.secondary}
                    size={EButtonSize.medium}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.trash, size: ESize.sm, color: 'text-danger-600' }}
                    text={tCommon('delete')}
                    disabled={!client}
                    onClick={() => open({ type: 'client-delete' })}
                />
            ) : null}
        </Div>
    );

    const tabOptions = [
        { value: 'subscriptions', label: tClients('subscriptionsTab') },
        { value: 'orders', label: tClients('ordersTab') },
        { value: 'credits', label: t('creditsTitle') },
        { value: 'payments', label: t('paymentsTitle') },
    ];

    const figures = [
        { label: tClients('history.spent'), value: history ? formatMoney(history.spent) : '—' },
        { label: tClients('history.lastSeen'), value: history?.lastDay ? formatDate(history.lastDay, locale) : '—' },
        { label: tClients('history.since'), value: history?.firstDay ? formatDate(history.firstDay, locale, { month: 'long', year: 'numeric' }) : '—' },
        {
            label: tClients('history.pass'),
            value: passDay
                ? tClients(history!.passUntil! >= tunisTodayKey() ? 'history.passUntil' : 'history.passEnded', { date: passDay })
                : tClients('history.noPass'),
        },
    ];

    return (
        <>
            {modalPortal(renderModalContent())}
            <LayoutWrapper
                title={tClients('title')}
                subTitle={clientName || <Skeleton className="mt-1 h-4 w-40" />}
                leftActions={backButton}
                rightActions={headerActions}
                mainSection={
                    isError ? (
                        <ErrorState onRetry={() => void refetch()} />
                    ) : isLoading || !client ? (
                        <Div className="flex min-h-48 items-center justify-center py-16">
                            <Spinner color="text-primary-500" size={ESize.lg} />
                        </Div>
                    ) : (
                        <Div className="space-y-5 rounded-2xl border border-gray-100 bg-white shadow-sm">
                            <Div className="flex flex-col justify-end border-b border-gray-100 sm:flex-row">
                                <PosStatButton
                                    icon={IconComponentsEnum.calendar}
                                    value={subscriptionsFailed ? '—' : String(subscriptions?.meta?.total ?? 0)}
                                    label={tClients('subscriptionsTab')}
                                    onClick={() => setTab('subscriptions')}
                                />
                                <PosStatButton
                                    icon={IconComponentsEnum.shoppingCart}
                                    value={ordersFailed ? '—' : String(orders?.meta?.total ?? 0)}
                                    label={tClients('ordersTab')}
                                    onClick={() => setTab('orders')}
                                />
                                {credits.length > 0 ? (
                                    <>
                                        <PosStatButton
                                            icon={IconComponentsEnum.layers}
                                            value={formatMoney(client.totalCredit)}
                                            label={t('totalCredit')}
                                            onClick={() => setTab('credits')}
                                        />
                                        <PosStatButton
                                            icon={IconComponentsEnum.checkCircle}
                                            value={formatMoney(client.totalPaid)}
                                            label={t('totalPaid')}
                                            onClick={() => setTab('payments')}
                                        />
                                    </>
                                ) : null}
                            </Div>

                            <Div className="flex flex-wrap items-center gap-3 px-4 sm:flex-nowrap sm:gap-5 sm:px-6">
                                <ClientAvatar
                                    name={clientName}
                                    imageUrl={client.imageUrl}
                                    onPick={
                                        isAdmin && client.canSetPhoto
                                            ? (file) => photoMutation.mutate(file)
                                            : undefined
                                    }
                                    isUploading={photoMutation.isPending}
                                    hint={isAdmin && !client.canSetPhoto ? tCommon('clientPhotoNeedsAccount') : undefined}
                                />
                                <Div className="flex min-w-0 flex-1 flex-col gap-1">
                                    <Label as="h2" variant={EVariantLabel.h4} color="text-gray-900" className="truncate">
                                        {clientName}
                                    </Label>
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="break-all">
                                        {[client.phone || t('noPhone'), client.email].filter(Boolean).join(' · ')}
                                    </Label>
                                    {client.address || client.taxId || client.cin ? (
                                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="truncate">
                                            {[
                                                client.address,
                                                client.cin ? tClients('cinValue', { value: client.cin }) : null,
                                                client.taxId ? tClients('taxIdValue', { value: client.taxId }) : null,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </Label>
                                    ) : null}
                                </Div>
                                <Div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end sm:gap-2">
                                    <Div className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
                                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                                            {t('remaining')}
                                        </Label>
                                        <Badge
                                            id="pos-client-remaining"
                                            text={client.remaining > 0 ? formatMoney(client.remaining) : t('settled')}
                                            type={client.remaining > 0 ? EBadgeType.warning : EBadgeType.success}
                                            size={EBadgeSize.medium}
                                        />
                                    </Div>
                                    {client.remaining > 0 ? (
                                        <Button
                                            id="pos-client-collect"
                                            type={EButtonType.primary}
                                            size={EButtonSize.medium}
                                            iconPosition="left"
                                            icon={{ name: IconComponentsEnum.wallet, size: ESize.sm, color: 'text-white' }}
                                            text={tClients('collectPayment')}
                                            className="min-h-11"
                                            onClick={() => router.push(`${Routes.Pos.register}?collect=${clientId}`)}
                                        />
                                    ) : null}
                                    <Div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50/80 px-2.5 py-1">
                                        <Toggle
                                            id="pos-client-newsletter-opt-out"
                                            label={tClients('receivesNewsletters')}
                                            checked={!client.newsletterOptOut}
                                            isLoading={updateClientMutation.isPending}
                                            onChange={(checked) => {
                                                updateClientMutation.mutate({ newsletterOptOut: !checked });
                                            }}
                                        />
                                        <Label variant={EVariantLabel.caption} color="text-gray-700" className="select-none font-medium">
                                            {tClients('receivesNewsletters')}
                                        </Label>
                                    </Div>
                                </Div>
                            </Div>

                            <Div className="px-4 sm:px-6">
                                <FigureRow figures={figures} />
                            </Div>

                            <Div className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
                                <Div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <Tabs
                                        variant="pills"
                                        options={tabOptions}
                                        value={tab}
                                        onChange={(value) => setTab(value as ClientTab)}
                                        className="w-full sm:w-auto"
                                    />
                                    {tab === 'credits' ? (
                                        <Button
                                            id="credit-add-btn"
                                            type={EButtonType.primary}
                                            size={EButtonSize.medium}
                                            iconPosition="left"
                                            icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                                            text={t('createCredit')}
                                            onClick={() => open({ type: 'credit-form' })}
                                        />
                                    ) : null}
                                    {tab === 'subscriptions' ? (
                                        <Button
                                            id="client-subscription-add-btn"
                                            type={EButtonType.primary}
                                            size={EButtonSize.medium}
                                            iconPosition="left"
                                            icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                                            text={tSubscriptions('new')}
                                            onClick={() => router.push(Routes.Pos.newSubscriptionFor(clientId))}
                                        />
                                    ) : null}
                                </Div>

                                {tab === 'credits' ? (
                                    <OrganismTable<CreditRecord>
                                        columns={creditColumns}
                                        rows={credits}
                                        pageSize={Math.max(credits.length, 1)}
                                        searchable={false}
                                        actions={creditActions}
                                        emptyMessage={t('emptyCredits')}
                                        page={1}
                                        totalRows={credits.length}
                                        onPageChange={() => undefined}
                                    />
                                ) : null}

                                {tab === 'payments' ? (
                                    <OrganismTable<PaymentRow>
                                        columns={paymentColumns}
                                        rows={payments}
                                        pageSize={Math.max(payments.length, 1)}
                                        searchable={false}
                                        actions={paymentActions.length > 0 ? paymentActions : undefined}
                                        emptyMessage={t('emptyPayments')}
                                        page={1}
                                        totalRows={payments.length}
                                        onPageChange={() => undefined}
                                    />
                                ) : null}

                                {tab === 'orders' && ordersFailed ? (
                                    <ErrorState onRetry={() => void refetchOrders()} />
                                ) : null}

                                {tab === 'orders' && !ordersFailed ? (
                                    <OrganismTable<PosOrder>
                                        columns={orderColumns}
                                        rows={orders?.data ?? []}
                                        pageSize={ORDERS_PER_PAGE}
                                        searchable={false}
                                        isLoading={ordersLoading}
                                        emptyMessage={tOrders('empty')}
                                        page={ordersPage}
                                        totalRows={orders?.meta?.total ?? 0}
                                        onPageChange={setOrdersPage}
                                        onClickRow={(row) => open({ type: 'order', orderId: row.id })}
                                    />
                                ) : null}

                                {tab === 'subscriptions' && subscriptionsFailed ? (
                                    <ErrorState onRetry={() => void refetchSubscriptions()} />
                                ) : null}

                                {tab === 'subscriptions' && !subscriptionsFailed ? (
                                    <OrganismTable<Subscription>
                                        columns={subscriptionColumns}
                                        rows={subscriptions?.data ?? []}
                                        pageSize={SUBSCRIPTIONS_PER_PAGE}
                                        searchable={false}
                                        isLoading={subscriptionsLoading}
                                        emptyMessage={tSubscriptions('empty')}
                                        page={subscriptionsPage}
                                        totalRows={subscriptions?.meta?.total ?? 0}
                                        onPageChange={setSubscriptionsPage}
                                        onClickRow={(row) => router.push(Routes.Pos.subscription(row.id))}
                                    />
                                ) : null}
                            </Div>
                        </Div>
                    )
                }
            />
        </>
    );
}

function ClientAvatar({
    name,
    imageUrl,
    onPick,
    isUploading,
    hint,
}: Readonly<{
    name: string;
    imageUrl?: string | null;
    /** Given when this user may change the photo. */
    onPick?: (file: File) => void;
    isUploading?: boolean;
    /** Why the photo cannot be changed. */
    hint?: string;
}>) {
    const tCommon = useTranslations('common');
    const src = getMediaUrl(imageUrl);
    return (
        <Div className="flex shrink-0 flex-col items-center gap-1">
            <Div className="relative flex size-14 items-center justify-center overflow-hidden rounded-xl bg-gray-100 sm:size-20">
                {src ? (
                    <Image src={src} alt={name} fill sizes="80px" className="object-cover" unoptimized />
                ) : (
                    <Icon name={IconComponentsEnum.user} size={ESize.xl} color="text-gray-400" />
                )}
            </Div>
            {onPick ? (
                <label className="flex min-h-11 cursor-pointer items-center rounded-md px-2 text-xs font-semibold text-primary-500 underline underline-offset-2 focus-within:ring-2 focus-within:ring-primary-500">
                    {isUploading ? tCommon('loading') : tCommon('changeClientPhoto')}
                    <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={isUploading}
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            // Cleared so that picking the same file again still uploads it.
                            event.target.value = '';
                            if (file) onPick(file);
                        }}
                    />
                </label>
            ) : null}
            {hint ? <span className="max-w-28 text-center text-xs text-gray-500">{hint}</span> : null}
        </Div>
    );
}
