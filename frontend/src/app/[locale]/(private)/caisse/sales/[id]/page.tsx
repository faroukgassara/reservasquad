'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import PosClientPickerModal from '@/components/Modals/PosClientPickerModal/PosClientPickerModal';
import OrganismPosDocumentLines from '@/components/Organisms/Pos/OrganismPosDocumentLines';
import PosInfoRow from '@/components/Organisms/Pos/PosInfoRow';
import PosStatButton from '@/components/Organisms/Pos/PosStatButton';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import { useAuthorization } from '@/hooks/useAuthorization';
import { usePosPdfLabels } from '@/hooks/usePosPdfLabels';
import { formatMoney } from '@/lib/daily-income-api';
import {
    cancelSaleOrder,
    confirmSaleOrder,
    createInvoiceFromSaleOrder,
    createSaleOrder,
    deleteSaleOrder,
    fetchSaleOrder,
    formatPosDate,
    formatSaleNumber,
    isEspaceOrderNote,
    markSaleOrderReady,
    personName,
    toAmount,
    toDateInput,
    updateSaleOrder,
    type PosClientRef,
    type SaleOrderDetail,
    type SaleOrderInput,
} from '@/lib/pos-api';
import {
    draftFromLine,
    draftTotals,
    draftToInput,
    isDraftValid,
    newDraftLine,
    type DocumentLineDraft,
} from '@/lib/pos-documents';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { Routes } from '@/lib/routes';
import { EButtonSize, EButtonType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { usePosDocument, usePosDocumentProducts } from '@/hooks/usePosDocument';
import PosDocumentLayout from '@/components/Organisms/Pos/PosDocumentLayout';
import PosClientField from '@/components/Organisms/Pos/PosClientField';
import { PosDeleteButton, PosPrintButton } from '@/components/Organisms/Pos/PosDocumentActions';

interface SaleForm {
    client: PosClientRef | null;
    validUntil: string;
    note: string;
    lines: DocumentLineDraft[];
}

type ModalState = 'client' | 'confirm' | 'invoice' | 'cancel' | 'delete';
type SaleAction = 'confirm' | 'cancel';

function formFromOrder(order: SaleOrderDetail): SaleForm {
    return {
        client: order.client,
        validUntil: toDateInput(order.validUntil),
        note: order.note ?? '',
        lines: order.lines.map(draftFromLine),
    };
}

export default function PosSaleOrderPage() {
    const t = useTranslations('pos.sales');
    const tCommon = useTranslations('common');
    const params = useParams<{ id: string }>();
    const orderId = params.id;
    const isNew = orderId === 'new';
    const router = useRouter();
    const { status: authStatus } = useSession();
    const queryClient = useQueryClient();
    const pdfLabels = usePosPdfLabels();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    useEffect(() => {
        if (authStatus !== 'loading' && !isAdmin) {
            router.replace(Routes.Pos.index);
        }
    }, [authStatus, isAdmin, router]);

    const {
        data: order,
        isLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ['sale-order', orderId],
        queryFn: () => fetchSaleOrder(orderId),
        enabled: isAdmin && !isNew,
    });

    const { data: products, isError: productsFailed, refetch: refetchProducts } = usePosDocumentProducts(isAdmin);

    const {
        form,
        patchForm,
        dirty,
        showErrors,
        discard,
        modalState,
        open,
        closeModal,
        modalPortal,
        onError,
        refuse,
        showSuccess,
        print,
        printing,
    } = usePosDocument<SaleOrderDetail, SaleForm, ModalState>({
        document: order,
        toForm: formFromOrder,
        initialForm: () => (isNew ? { client: null, validUntil: '', note: '', lines: [newDraftLine()] } : null),
    });

    const status = order?.status ?? 'DRAFT';
    const editable = isNew || status === 'DRAFT' || status === 'SENT';
    const activeInvoice = order?.invoices.find(
        (invoice) => invoice.type === 'INVOICE' && invoice.status !== 'CANCELLED',
    );

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['sale-order', orderId] });
        void queryClient.invalidateQueries({ queryKey: ['sale-orders'] });
    };

    const buildPayload = (): SaleOrderInput | null => {
        if (!form) return null;
        const valid = !!form.client && form.lines.length > 0 && form.lines.every(isDraftValid);
        if (!valid) {
            refuse(form.client ? t('invalidLines') : t('clientRequired'));
            return null;
        }
        return {
            clientId: form.client!.id,
            validUntil: form.validUntil || null,
            note: form.note.trim() || null,
            lines: form.lines.map(draftToInput),
        };
    };

    const saveMutation = useMutation({
        mutationFn: (payload: SaleOrderInput) => (isNew ? createSaleOrder(payload) : updateSaleOrder(orderId, payload)),
        onSuccess: (saved) => {
            void queryClient.invalidateQueries({ queryKey: ['sale-orders'] });
            showSuccess(t('saved'));
            if (isNew) {
                router.replace(Routes.Pos.sale(saved.id));
                return;
            }
            refresh();
        },
        onError,
    });

    const actionMutation = useMutation({
        mutationFn: async ({ action, payload }: { action: SaleAction; payload: SaleOrderInput | null }) => {
            if (payload) await updateSaleOrder(orderId, payload);
            if (action === 'confirm') return confirmSaleOrder(orderId);
            return cancelSaleOrder(orderId);
        },
        onSuccess: (_, { action }) => {
            refresh();
            const messages = { confirm: t('confirmed'), cancel: t('cancelled') };
            showSuccess(messages[action]);
            closeModal();
        },
        onError,
    });

    const readyMutation = useMutation({
        mutationFn: () => markSaleOrderReady(orderId),
        onSuccess: () => {
            refresh();
            showSuccess(t('readySent'));
        },
        onError,
    });

    const invoiceMutation = useMutation({
        mutationFn: () => createInvoiceFromSaleOrder(orderId),
        onSuccess: (invoice) => {
            refresh();
            void queryClient.invalidateQueries({ queryKey: ['invoices'] });
            router.push(Routes.Pos.invoice(invoice.id));
        },
        onError,
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteSaleOrder(orderId),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['sale-orders'] });
            closeModal();
            router.push(Routes.Pos.sales);
        },
        onError,
    });

    const handleSave = () => {
        const payload = buildPayload();
        if (payload) saveMutation.mutate(payload);
    };

    const runAction = (action: SaleAction) => {
        let payload: SaleOrderInput | null = null;
        if (action !== 'cancel' && dirty) {
            payload = buildPayload();
            if (!payload) return;
        }
        actionMutation.mutate({ action, payload });
    };

    const requestConfirm = () => {
        // An invalid draft is reported before asking anything.
        if (dirty && !buildPayload()) return;
        open('confirm');
    };

    /** What is about to change: number, client and amount. */
    const documentSummary = () => {
        if (!order || !form) return '';
        const total = dirty ? draftTotals(form.lines).total : toAmount(order.total);
        return [formatSaleNumber(order.number), personName(form.client), formatMoney(total)].join(' · ');
    };

    const handlePrint = () => {
        if (!order) return;
        void print(async () => {
            const { printSaleOrderPdf } = await import('@/lib/pos-documents-pdf');
            await printSaleOrderPdf(order, pdfLabels);
        });
    };

    const renderModal = () => {
        if (modalState === 'client') {
            return <PosClientPickerModal selectedId={form?.client?.id} onSelect={(client) => patchForm({ client })} />;
        }
        if (modalState === 'confirm') {
            return (
                <ConfirmationModal
                    title={t('confirm')}
                    description={t('confirmOrderBody')}
                    itemName={documentSummary()}
                    submitBtnText={t('confirm')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => runAction('confirm')}
                    isLoading={actionMutation.isPending}
                    icon={IconComponentsEnum.alert}
                />
            );
        }
        if (modalState === 'invoice') {
            return (
                <ConfirmationModal
                    title={t('createInvoice')}
                    description={t('createInvoiceBody')}
                    itemName={documentSummary()}
                    submitBtnText={t('createInvoice')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => invoiceMutation.mutate()}
                    isLoading={invoiceMutation.isPending}
                    icon={IconComponentsEnum.filetext}
                />
            );
        }
        if (modalState === 'cancel') {
            return (
                <ConfirmationModal
                    title={t('cancel')}
                    description={order?.onAccount ? t('cancelConfirmAccount') : t('cancelConfirm')}
                    submitBtnText={t('cancel')}
                    cancelBtnText={tCommon('return')}
                    onSubmit={() => runAction('cancel')}
                    isLoading={actionMutation.isPending}
                    danger
                    icon={IconComponentsEnum.alert}
                    itemName={
                        order ? `${formatSaleNumber(order.number)} · ${formatMoney(toAmount(order.total))}` : undefined
                    }
                />
            );
        }
        if (modalState === 'delete') {
            return (
                <ConfirmationModal
                    title={tCommon('delete')}
                    description={t('deleteConfirm')}
                    submitBtnText={tCommon('delete')}
                    cancelBtnText={tCommon('cancel')}
                    onSubmit={() => deleteMutation.mutate()}
                    isLoading={deleteMutation.isPending}
                    danger
                    itemName={
                        order ? `${formatSaleNumber(order.number)} · ${formatMoney(toAmount(order.total))}` : undefined
                    }
                />
            );
        }
        return null;
    };

    const busy =
        saveMutation.isPending || actionMutation.isPending || invoiceMutation.isPending || readyMutation.isPending;
    const amountPaid = toAmount(order?.amountPaid);
    // What the till really took: a debt on the account is removed by cancelling, money has to be refunded.
    const onAccount = order?.onAccount ?? 0;
    const collected = amountPaid - onAccount;
    const title = order ? formatSaleNumber(order.number) : t('newTitle');

    const actions = (
        <>
            {!isNew && editable ? (
                <Button
                    id="sale-confirm"
                    type={dirty ? EButtonType.secondary : EButtonType.primary}
                    size={EButtonSize.small}
                    text={t('confirm')}
                    disabled={busy}
                    onClick={requestConfirm}
                />
            ) : null}
            {order?.note === 'ESPACE_BUVETTE' && status === 'CONFIRMED' && amountPaid < toAmount(order.total) ? (
                <Button
                    id="sale-ready"
                    type={EButtonType.primary}
                    size={EButtonSize.small}
                    text={order.readyAt ? t('isReady') : t('markReady')}
                    isLoading={readyMutation.isPending}
                    loadingText={tCommon('processing')}
                    disabled={busy || Boolean(order.readyAt)}
                    onClick={() => readyMutation.mutate()}
                />
            ) : null}
            {status === 'CONFIRMED' && !activeInvoice ? (
                <Button
                    id="sale-invoice"
                    type={EButtonType.primary}
                    size={EButtonSize.small}
                    text={t('createInvoice')}
                    isLoading={invoiceMutation.isPending}
                    loadingText={tCommon('creating')}
                    disabled={busy}
                    onClick={() => open('invoice')}
                />
            ) : null}
            {order ? (
                <PosPrintButton
                    id="sale-print"
                    text={t('print')}
                    disabled={dirty}
                    printing={printing}
                    onClick={handlePrint}
                />
            ) : null}
            <Div className="flex flex-wrap gap-2 empty:hidden sm:ms-4 sm:border-s sm:border-gray-200 sm:ps-4">
                {/* Unpaid orders, or student rewards not handed over yet (cancelling gives the points back). */}
                {order &&
                status !== 'CANCELLED' &&
                (collected < 0.0005 ||
                    (['ESPACE_REWARD', 'ESPACE_PRESENCE_REWARD', 'ESPACE_WHEEL_REWARD'].includes(order.note ?? '') &&
                        !order.handedOverAt)) ? (
                    <Button
                        id="sale-cancel"
                        type={EButtonType.secondary}
                        size={EButtonSize.small}
                        text={t('cancel')}
                        disabled={busy}
                        onClick={() => open('cancel')}
                    />
                ) : null}
                {order && isAdmin && (status === 'DRAFT' || status === 'CANCELLED') ? (
                    <PosDeleteButton id="sale-delete" disabled={busy} onClick={() => open('delete')} />
                ) : null}
            </Div>
        </>
    );

    const pipelineSteps = [
        { key: 'DRAFT', label: t('statusDRAFT') },
        ...(status === 'SENT' ? [{ key: 'SENT', label: t('statusSENT') }] : []),
        { key: 'CONFIRMED', label: t('statusCONFIRMED') },
    ];

    const loading = !form || (!isNew && (isLoading || !order));

    if (authStatus === 'loading' || !isAdmin) {
        return null;
    }

    const stats = order ? (
        <>
            <PosStatButton
                icon={IconComponentsEnum.filetext}
                value={String(order.invoices.length)}
                label={t('invoicesStat')}
                onClick={
                    order.invoices.length > 0
                        ? () =>
                              discard.guard(() =>
                                  router.push(Routes.Pos.invoice((activeInvoice ?? order.invoices[0]).id)),
                              )
                        : undefined
                }
            />
            <PosStatButton
                icon={IconComponentsEnum.checkCircle}
                value={formatMoney(amountPaid)}
                label={order?.note === 'ESPACE_REWARD' ? t('paidWithPointsStat') : t('paidStat')}
            />
        </>
    ) : null;

    return (
        <PosDocumentLayout
            id="sale"
            section={t('title')}
            title={title}
            listHref={Routes.Pos.sales}
            discard={discard}
            modal={modalPortal(renderModal())}
            failed={isError && !order}
            onRetry={() => void refetch()}
            loading={loading}
            actions={actions}
            steps={pipelineSteps}
            activeStep={status}
            cancelledLabel={status === 'CANCELLED' ? t('statusCANCELLED') : undefined}
            stats={stats}
            footer={
                editable
                    ? {
                          dirty,
                          onSave: handleSave,
                          isSaving: saveMutation.isPending,
                          disabled: busy || !(isNew || dirty),
                      }
                    : undefined
            }
        >
            {form ? (
                <>
                    <Div className="grid gap-x-10 gap-y-3 lg:grid-cols-2">
                        <Div className="space-y-3">
                            {editable ? (
                                <PosClientField
                                    id="sale-client"
                                    label={t('client')}
                                    placeholder={t('pickClient')}
                                    client={form.client}
                                    error={showErrors && !form.client}
                                    onClick={() => open('client')}
                                />
                            ) : (
                                <PosInfoRow label={t('client')} value={personName(order?.client)} />
                            )}
                            {order?.client.phone ? <PosInfoRow label={t('phone')} value={order.client.phone} /> : null}
                        </Div>
                        <Div className="space-y-3">
                            {editable ? (
                                <DatePickerField
                                    id="sale-valid-until"
                                    label={t('validUntil')}
                                    value={form.validUntil}
                                    onChange={(validUntil) => patchForm({ validUntil })}
                                />
                            ) : (
                                <PosInfoRow
                                    label={t('validUntil')}
                                    value={order?.validUntil ? formatPosDate(order.validUntil) : '—'}
                                />
                            )}
                            {order ? (
                                <>
                                    <PosInfoRow label={t('date')} value={formatPosDate(order.orderDate)} />
                                    <PosInfoRow label={t('salesperson')} value={personName(order.salesperson)} />
                                </>
                            ) : null}
                        </Div>
                    </Div>

                    {editable && productsFailed ? <ErrorState onRetry={() => void refetchProducts()} /> : null}

                    <OrganismPosDocumentLines
                        lines={form.lines}
                        onChange={(lines) => patchForm({ lines })}
                        products={products?.data ?? []}
                        totalProducts={products?.meta?.total}
                        amountPaid={order ? amountPaid : undefined}
                        readOnly={!editable}
                        showErrors={showErrors}
                    />

                    {editable && !isEspaceOrderNote(form.note) ? (
                        <Input
                            id="sale-note"
                            label={t('note')}
                            isTextArea
                            rows={3}
                            value={form.note}
                            onChange={(e) => patchForm({ note: e.target.value })}
                        />
                    ) : order?.note && isEspaceOrderNote(order.note) ? (
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="block">
                            {t(`espaceOrigin.${order.note}`)}
                        </Label>
                    ) : order?.note ? (
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color="text-gray-600"
                            className="block whitespace-pre-line"
                        >
                            {order.note}
                        </Label>
                    ) : null}
                </>
            ) : null}
        </PosDocumentLayout>
    );
}
