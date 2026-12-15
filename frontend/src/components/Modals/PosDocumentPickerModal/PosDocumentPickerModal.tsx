'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import PosPartialHint from '@/components/Organisms/Pos/PosPartialHint';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import Modal from '@/components/Primitives/Modal/Modal';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { useCurrentModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { formatMoney } from '@/lib/daily-income-api';
import {
    activateSubscription,
    cancelSaleOrder,
    cancelSubscription,
    fetchInvoices,
    handOverSaleOrder,
    fetchSaleOrders,
    fetchSubscriptions,
    formatPosDate,
    formatSaleNumber,
    formatSubscriptionNumber,
    isEspaceOrderNote,
    markSaleOrderReady,
    personName,
    round3,
    saleOrderItemsLabel,
    toAmount,
    type PosClientRef,
} from '@/lib/pos-api';
import { EButtonSize, EButtonType, EInputType, ESize, EToastType, EVariantLabel } from '@/Enum/Enum';

export type DocumentPaymentKind = 'settle' | 'deposit';
export type PayableDocumentSource = 'invoice' | 'subscription' | 'saleOrder';

type PickerCaptions = {
    points: string;
    presence: string;
    wheel: string;
    buvette: string;
    room: string;
    subscriptionPresence: string;
};

export interface PayableDocument {
    id: string;
    number: string;
    caption: string;
    /** Cart / till line name — product or items, never a generic "Règlement". */
    label: string;
    client: PosClientRef;
    total: number;
    amountPaid: number;
    /** Paid by the student's points or attendance reward: cancelling gives them back. */
    isReward?: boolean;
    /** Snack-bar orders placed from the app; undefined for every other document. */
    ready?: boolean;
}

const isRewardNote = (note: string | null | undefined) =>
    note === 'ESPACE_REWARD' || note === 'ESPACE_PRESENCE_REWARD' || note === 'ESPACE_WHEEL_REWARD';

interface PosDocumentPickerModalProps {
    source: PayableDocumentSource;
    onSelect: (selection: { document: PayableDocument; amount: number; kind: DocumentPaymentKind }) => void;
}

/** Keys every picker (invoice, subscription, sale order) defines. */
type SharedPickerKey = 'title' | 'subtitle' | 'search' | 'empty' | 'settle';

/** Distinct from register badge keys (`['subscriptions','payable','']` → Paginated). */
const SOURCE_QUERY_KEY: Record<PayableDocumentSource, string> = {
    invoice: 'invoices-picker',
    subscription: 'subscriptions-picker',
    saleOrder: 'sale-orders-picker',
};

function remainingOf(document: PayableDocument): number {
    return round3(document.total - document.amountPaid);
}

/** What the order is: its products first, then where it came from (never a raw ESPACE_* marker). */
function saleOrderCaption(
    order: { note: string | null; orderDate: string; lines?: { productName: string; quantity: string | number }[] },
    captions: PickerCaptions,
): string {
    const items = saleOrderItemsLabel(order.lines);
    if (isEspaceOrderNote(order.note)) {
        const origin = order.note === 'ESPACE_REWARD'
            ? captions.points
            : order.note === 'ESPACE_PRESENCE_REWARD'
              ? captions.presence
              : order.note === 'ESPACE_WHEEL_REWARD'
                ? captions.wheel
                : order.note === 'ESPACE_ROOM'
                  ? captions.room
                  : captions.buvette;
        return items ? `${items} · ${origin}` : origin;
    }
    const note = order.note?.trim();
    if (note) return items ? `${items} · ${note}` : note;
    return items || formatPosDate(order.orderDate);
}

async function fetchPayableDocuments(
    source: PayableDocumentSource,
    captions: PickerCaptions,
    search?: string,
): Promise<{ documents: PayableDocument[]; total: number }> {
    const params = { page: 1, perPage: 30, payable: true, search };
    if (source === 'subscription') {
        const { data, meta } = await fetchSubscriptions(params);
        const documents = data.map((subscription) => ({
            id: subscription.id,
            number: formatSubscriptionNumber(subscription.number),
            label: subscription.productName,
            caption:
                subscription.note === 'ESPACE_REWARD'
                    ? `${subscription.productName} · ${captions.points}`
                    : subscription.note === 'ESPACE_PRESENCE_REWARD'
                      ? `${subscription.productName} · ${captions.subscriptionPresence}`
                      : subscription.note === 'ESPACE_WHEEL_REWARD'
                        ? `${subscription.productName} · ${captions.wheel}`
                      : `${subscription.productName} · ${formatPosDate(subscription.startDate)} - ${formatPosDate(subscription.endDate)}`,
            client: subscription.client,
            total: toAmount(subscription.total),
            amountPaid: toAmount(subscription.amountPaid),
            isReward: isRewardNote(subscription.note),
        }));
        return { documents, total: meta.total };
    }
    if (source === 'saleOrder') {
        const { data, meta } = await fetchSaleOrders(params);
        const documents = data.map((order) => {
            const items = saleOrderItemsLabel(order.lines);
            return {
                id: order.id,
                number: formatSaleNumber(order.number),
                label: items || formatSaleNumber(order.number),
                caption: saleOrderCaption(order, captions),
                client: order.client,
                total: toAmount(order.total),
                amountPaid: toAmount(order.amountPaid),
                isReward: isRewardNote(order.note),
                ready: order.note === 'ESPACE_BUVETTE' ? Boolean(order.readyAt) : undefined,
            };
        });
        return { documents, total: meta.total };
    }
    const { data, meta } = await fetchInvoices(params);
    const documents = data.map((invoice) => ({
        id: invoice.id,
        number: invoice.displayNumber,
        label: invoice.displayNumber,
        caption: formatPosDate(invoice.invoiceDate),
        client: invoice.client,
        total: toAmount(invoice.total),
        amountPaid: toAmount(invoice.amountPaid),
    }));
    return { documents, total: meta.total };
}

export default function PosDocumentPickerModal({ source, onSelect }: Readonly<PosDocumentPickerModalProps>) {
    const t = useTranslations('pos.saleOrderPicker');
    const tInvoice = useTranslations('pos.invoicePicker');
    const tSaleOrder = t;
    const tSubscription = useTranslations('pos.subscriptionPicker');
    // Typed per namespace: a namespace chosen from a plain string map fails next-intl's key checks.
    const tSource = (key: SharedPickerKey) => {
        if (source === 'invoice') return tInvoice(key);
        if (source === 'subscription') return tSubscription(key);
        return tSaleOrder(key);
    };
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [selected, setSelected] = useState<PayableDocument | null>(null);
    const [kind, setKind] = useState<DocumentPaymentKind>('settle');
    const [amount, setAmount] = useState('');
    const [amountError, setAmountError] = useState<string | null>(null);
    const [confirmUndo, setConfirmUndo] = useState(false);
    const [confirmCancel, setConfirmCancel] = useState(false);
    const { isAllowed } = useAuthorization();

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
        return () => clearTimeout(timer);
    }, [search]);

    const captions: PickerCaptions = {
        points: tSaleOrder('captionPoints'),
        presence: tSaleOrder('captionPresence'),
        wheel: tSaleOrder('captionWheel'),
        buvette: tSaleOrder('captionBuvette'),
        room: tSaleOrder('captionRoom'),
        subscriptionPresence: tSubscription('captionPresence'),
    };
    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: [SOURCE_QUERY_KEY[source], 'payable', debouncedSearch],
        queryFn: () => fetchPayableDocuments(source, captions, debouncedSearch || undefined),
    });
    const documents = data?.documents ?? [];

    const selectedRemaining = selected ? remainingOf(selected) : 0;
    const needsActivationOnly = source === 'subscription' && !!selected && selectedRemaining <= 0.0005;
    // Reward orders are already paid: the only step left at the till is giving the items.
    const needsHandOverOnly = source === 'saleOrder' && !!selected && selectedRemaining <= 0.0005;

    const activateMutation = useMutation({
        mutationFn: (id: string) => activateSubscription(id),
        onSuccess: async () => {
            openToast(tCommon('success'), tSubscription('activated'), { type: EToastType.SUCCESS });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
                queryClient.invalidateQueries({ queryKey: ['subscriptions-picker'] }),
            ]);
            closeModal();
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || tSubscription('activateFailed'), { type: EToastType.ERROR });
        },
    });

    const handOverMutation = useMutation({
        mutationFn: (id: string) => handOverSaleOrder(id),
        onSuccess: async () => {
            openToast(tCommon('success'), t('handedOver'), { type: EToastType.SUCCESS });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['sale-orders'] }),
                queryClient.invalidateQueries({ queryKey: ['sale-orders-picker'] }),
            ]);
            closeModal();
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('handOverFailed'), { type: EToastType.ERROR });
        },
    });

    const readyMutation = useMutation({
        mutationFn: (id: string) => markSaleOrderReady(id),
        onSuccess: async () => {
            openToast(tCommon('success'), t('readySent'), { type: EToastType.SUCCESS });
            await queryClient.invalidateQueries({ queryKey: ['sale-orders-picker'] });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('readyFailed'), { type: EToastType.ERROR });
        },
    });

    const readyingId = readyMutation.isPending ? readyMutation.variables : null;

    // Same roles as the backend: cashiers (USER) and admins can cancel unpaid docs at the till.
    const canStaffCancel = isAllowed({ anyRoles: ['ADMIN', 'USER'] });
    const canUndoReward =
        !!selected?.isReward &&
        (needsHandOverOnly || needsActivationOnly) &&
        canStaffCancel &&
        (source === 'subscription' || source === 'saleOrder');
    // Unpaid abonnement / commande: cancel instead of collecting payment.
    const canCancelDocument =
        canStaffCancel &&
        (source === 'subscription' || source === 'saleOrder') &&
        !!selected &&
        !selected.isReward &&
        selected.amountPaid <= 0.0005;
    const cancelMutation = useMutation({
        mutationFn: async (id: string): Promise<'reward' | 'document'> => {
            if (source === 'subscription') await cancelSubscription(id);
            else await cancelSaleOrder(id);
            return selected?.isReward ? 'reward' : 'document';
        },
        onSuccess: async (kind) => {
            const successMessage =
                kind === 'reward'
                    ? t('undoneReward')
                    : source === 'subscription'
                      ? tSubscription('cancelled')
                      : t('cancelledOrder');
            openToast(tCommon('success'), successMessage, { type: EToastType.SUCCESS });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['sale-orders'] }),
                queryClient.invalidateQueries({ queryKey: ['sale-orders-picker'] }),
                queryClient.invalidateQueries({ queryKey: ['subscriptions'] }),
                queryClient.invalidateQueries({ queryKey: ['subscriptions-picker'] }),
            ]);
            closeModal();
        },
        onError: (error: Error) => {
            const fallback =
                confirmUndo
                    ? t('undoRewardFailed')
                    : source === 'subscription'
                      ? tSubscription('cancelFailed')
                      : t('cancelOrderFailed');
            openToast(tCommon('error'), error.message || fallback, { type: EToastType.ERROR });
        },
    });
    const busy = activateMutation.isPending || handOverMutation.isPending || cancelMutation.isPending;

    const depositCreditHint = (document: PayableDocument) => {
        const value = Number(amount.replace(',', '.'));
        const deposit = Number.isFinite(value) && value > 0 ? value : 0;
        return t('depositCreditHint', { value: formatMoney(Math.max(0, round3(remainingOf(document) - deposit))) });
    };

    const confirm = () => {
        if (!selected) return;
        if (confirmUndo || confirmCancel) {
            cancelMutation.mutate(selected.id);
            return;
        }
        if (needsActivationOnly) {
            activateMutation.mutate(selected.id);
            return;
        }
        if (needsHandOverOnly) {
            handOverMutation.mutate(selected.id);
            return;
        }
        const remaining = remainingOf(selected);
        if (kind === 'settle') {
            onSelect({ document: selected, amount: remaining, kind });
            closeModal();
            return;
        }
        const value = Number(amount.replace(',', '.'));
        if (!Number.isFinite(value) || value <= 0) {
            setAmountError(t('invalidAmount'));
            return;
        }
        if (value > remaining + 0.0005) {
            setAmountError(t('amountExceeds', { value: formatMoney(remaining) }));
            return;
        }
        onSelect({ document: selected, amount: round3(value), kind });
        closeModal();
    };

    const dangerConfirm = confirmUndo || confirmCancel;
    const backLabel = confirmUndo
        ? t('keepReward')
        : confirmCancel
          ? source === 'subscription'
            ? tSubscription('keep')
            : t('keepOrder')
          : tCommon('back');
    const primaryLabel = confirmUndo
        ? t('undoRewardConfirm')
        : confirmCancel
          ? source === 'subscription'
            ? tSubscription('cancelConfirm')
            : t('cancelOrderConfirm')
          : needsActivationOnly
            ? tSubscription('activate')
            : needsHandOverOnly
              ? t('handOver')
              : t('addToOrder');

    return (
        <Modal
            title={tSource('title')}
            subTitle={tSource('subtitle')}
            canClose
            canCloseOnClickOutisde
            className="w-[min(94vw,560px)]"
        >
            <Div className="flex flex-col gap-4">
                {selected ? (
                    <Div className="space-y-4">
                        <Div className="rounded-lg border border-gray-100 bg-gray-50 px-4 py-3">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold">
                                {`${selected.number} · ${personName(selected.client)}`}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-600" className="tabular-nums">
                                {t('amounts', {
                                    total: formatMoney(selected.total),
                                    remaining: formatMoney(remainingOf(selected)),
                                })}
                            </Label>
                        </Div>
                        {confirmUndo ? (
                            <Div className="rounded-lg border border-danger-100 bg-danger-50 px-4 py-3">
                                <Label variant={EVariantLabel.bodySmall} color="text-danger-700" className="block font-semibold">
                                    {t('undoRewardTitle')}
                                </Label>
                                <Label variant={EVariantLabel.caption} color="text-danger-700" className="mt-1 block">
                                    {t('undoRewardHint')}
                                </Label>
                            </Div>
                        ) : confirmCancel ? (
                            <Div className="rounded-lg border border-danger-100 bg-danger-50 px-4 py-3">
                                <Label variant={EVariantLabel.bodySmall} color="text-danger-700" className="block font-semibold">
                                    {source === 'subscription' ? tSubscription('cancelTitle') : t('cancelOrderTitle')}
                                </Label>
                                <Label variant={EVariantLabel.caption} color="text-danger-700" className="mt-1 block">
                                    {source === 'subscription' ? tSubscription('cancelHint') : t('cancelOrderHint')}
                                </Label>
                            </Div>
                        ) : needsActivationOnly ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                                {tSubscription('activatePaidHint')}
                            </Label>
                        ) : needsHandOverOnly ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                                {t('handOverHint')}
                            </Label>
                        ) : (
                            <>
                                <Tabs
                                    variant="pills"
                                    options={[
                                        { value: 'settle', label: tSource('settle') },
                                        { value: 'deposit', label: t('deposit') },
                                    ]}
                                    value={kind}
                                    onChange={(value) => {
                                        setKind(value as DocumentPaymentKind);
                                        setAmountError(null);
                                    }}
                                    className="w-full"
                                />
                                <Div className="grid">
                                    <Div className={twMerge('col-start-1 row-start-1', kind !== 'deposit' && 'invisible')}>
                                        <Input
                                            id="pos-document-deposit"
                                            label={t('depositAmount')}
                                            type={EInputType.number}
                                            value={amount}
                                            onChange={(e) => {
                                                setAmount(e.target.value);
                                                setAmountError(null);
                                            }}
                                            hintText={amountError ?? depositCreditHint(selected)}
                                            error={!!amountError}
                                        />
                                    </Div>
                                    <Div className={twMerge('col-start-1 row-start-1', kind !== 'settle' && 'invisible')}>
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                                            {t('settleHint', { value: formatMoney(remainingOf(selected)) })}
                                        </Label>
                                    </Div>
                                </Div>
                            </>
                        )}
                        <Div className="flex gap-3">
                            <Button
                                id="pos-document-back"
                                type={EButtonType.secondary}
                                size={EButtonSize.medium}
                                text={backLabel}
                                onClick={() => {
                                    if (confirmUndo) setConfirmUndo(false);
                                    else if (confirmCancel) setConfirmCancel(false);
                                    else setSelected(null);
                                }}
                                className="flex-1"
                                disabled={busy}
                            />
                            <Button
                                id="pos-document-confirm"
                                type={EButtonType.primary}
                                size={EButtonSize.medium}
                                text={primaryLabel}
                                onClick={confirm}
                                isLoading={busy}
                                loadingText={tCommon('processing')}
                                className={twMerge('flex-1', dangerConfirm && 'bg-solid-danger hover:brightness-110')}
                            />
                        </Div>
                        {canUndoReward && !dangerConfirm ? (
                            <button
                                type="button"
                                id="pos-document-undo-reward"
                                onClick={() => setConfirmUndo(true)}
                                disabled={busy}
                                className="mx-auto flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-danger-600 underline-offset-2 hover:underline disabled:opacity-50"
                            >
                                {t('undoReward')}
                            </button>
                        ) : null}
                        {canCancelDocument && !dangerConfirm ? (
                            <button
                                type="button"
                                id="pos-document-cancel"
                                onClick={() => setConfirmCancel(true)}
                                disabled={busy}
                                className="mx-auto flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-danger-600 underline-offset-2 hover:underline disabled:opacity-50"
                            >
                                {source === 'subscription' ? tSubscription('cancel') : t('cancelOrder')}
                            </button>
                        ) : null}
                    </Div>
                ) : (
                    <>
                        <Input
                            id="pos-document-search"
                            autoFocus
                            leftIcon="search"
                            placeholder={tSource('search')}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <Div className="max-h-[50dvh] min-h-40 space-y-1 overflow-y-auto">
                            {isLoading ? (
                                <Div className="flex justify-center py-8">
                                    <Spinner size={ESize.lg} color="text-primary-500" />
                                </Div>
                            ) : null}
                            {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
                            {data && documents.length === 0 ? (
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="py-6">
                                    {tSource('empty')}
                                </Label>
                            ) : null}
                            {documents.map((document) => (
                                <Div key={document.id} className="flex items-stretch gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelected(document);
                                            setConfirmUndo(false);
                                            setConfirmCancel(false);
                                            setKind('settle');
                                            setAmount('');
                                            setAmountError(null);
                                        }}
                                        className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2.5 text-start transition-colors hover:bg-gray-50"
                                    >
                                        <EspaceAvatar
                                            firstName={document.client.firstName}
                                            lastName={document.client.lastName}
                                            imageUrl={document.client.user?.imageUrl}
                                        />
                                        <Div className="flex min-w-0 flex-1 flex-col">
                                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="truncate font-medium">
                                                {`${document.number} · ${personName(document.client)}`}
                                            </Label>
                                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="truncate">
                                                {document.caption}
                                            </Label>
                                        </Div>
                                        <Div className="flex shrink-0 flex-col items-end">
                                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="tabular-nums">
                                                {formatMoney(document.total)}
                                            </Label>
                                            {remainingOf(document) <= 0.0005 && source === 'subscription' ? (
                                                <Label variant={EVariantLabel.caption} color="text-success-700" className="tabular-nums">
                                                    {tSubscription('toActivate')}
                                                </Label>
                                            ) : remainingOf(document) <= 0.0005 && source === 'saleOrder' ? (
                                                <Label variant={EVariantLabel.caption} color="text-success-700" className="tabular-nums">
                                                    {t('toHandOver')}
                                                </Label>
                                            ) : document.amountPaid > 0 ? (
                                                <Label variant={EVariantLabel.caption} color="text-warning-700" className="tabular-nums">
                                                    {t('remaining', { value: formatMoney(remainingOf(document)) })}
                                                </Label>
                                            ) : document.ready ? (
                                                <Label variant={EVariantLabel.caption} color="text-success-700">
                                                    {t('isReady')}
                                                </Label>
                                            ) : null}
                                        </Div>
                                    </button>
                                    {document.ready === false ? (
                                        <button
                                            type="button"
                                            id={`pos-document-ready-${document.id}`}
                                            aria-label={t('markReadyFor', {
                                                client: personName(document.client),
                                                number: document.number,
                                            })}
                                            onClick={() => readyMutation.mutate(document.id)}
                                            disabled={readyMutation.isPending}
                                            aria-busy={readyingId === document.id || undefined}
                                            className="relative shrink-0 cursor-pointer rounded-lg border border-success-200 bg-success-50 px-3 text-sm font-semibold text-success-700 transition-colors hover:bg-success-100 disabled:opacity-50"
                                        >
                                            {readyingId === document.id ? (
                                                <span className="absolute inset-0 flex items-center justify-center">
                                                    <Spinner size={ESize.sm} color="text-success-700" />
                                                </span>
                                            ) : null}
                                            <span className={readyingId === document.id ? 'opacity-0' : undefined}>
                                                {t('markReady')}
                                            </span>
                                        </button>
                                    ) : null}
                                </Div>
                            ))}
                        </Div>
                        <PosPartialHint shown={documents.length} total={data?.total} />
                    </>
                )}
            </Div>
        </Modal>
    );
}
