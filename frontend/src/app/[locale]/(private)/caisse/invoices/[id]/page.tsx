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
import Badge from '@/components/Primitives/Badge/Badge';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useAuthorization } from '@/hooks/useAuthorization';
import { usePosPdfLabels } from '@/hooks/usePosPdfLabels';
import { formatMoney } from '@/lib/daily-income-api';
import {
    cancelInvoice,
    createCreditNote,
    createInvoice,
    deleteInvoice,
    deleteInvoicePayment,
    fetchInvoice,
    formatInvoiceNumber,
    formatPosDate,
    formatSaleNumber,
    formatSubscriptionNumber,
    personName,
    postInvoice,
    resetInvoiceToDraft,
    round3,
    STAMP_DUTY,
    toAmount,
    toDateInput,
    todayInput,
    updateInvoice,
    type InvoiceDetail,
    type InvoiceInput,
    type InvoicePayment,
    type PosClientRef,
} from '@/lib/pos-api';
import {
    PAYMENT_STATE_BADGE,
    draftFromLine,
    draftToInput,
    draftTotals,
    isDraftValid,
    newDraftLine,
    type DocumentLineDraft,
} from '@/lib/pos-documents';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { usePosNote } from '@/hooks/usePosNote';
import { Routes } from '@/lib/routes';
import { EBadgeSize, EButtonSize, EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { usePosDocument, usePosDocumentProducts } from '@/hooks/usePosDocument';
import PosDocumentLayout from '@/components/Organisms/Pos/PosDocumentLayout';
import PosClientField from '@/components/Organisms/Pos/PosClientField';
import { PosDeleteButton, PosPrintButton } from '@/components/Organisms/Pos/PosDocumentActions';

interface InvoiceForm {
    client: PosClientRef | null;
    invoiceDate: string;
    dueDate: string;
    note: string;
    withStampDuty: boolean;
    lines: DocumentLineDraft[];
}

type InvoiceAction = 'post' | 'draft' | 'cancel' | 'credit-note';

type ModalState =
    | { type: 'client' }
    | { type: 'post' }
    | { type: 'draft' }
    | { type: 'credit-note' }
    | { type: 'cancel' }
    | { type: 'delete' }
    | { type: 'payment-delete'; payment: InvoicePayment };

function formFromInvoice(invoice: InvoiceDetail): InvoiceForm {
    return {
        client: invoice.client,
        invoiceDate: toDateInput(invoice.invoiceDate),
        dueDate: toDateInput(invoice.dueDate),
        note: invoice.note ?? '',
        withStampDuty: toAmount(invoice.stampDuty) > 0,
        lines: invoice.lines.map(draftFromLine),
    };
}

export default function PosInvoicePage() {
    const t = useTranslations('pos.invoices');
    const tCommon = useTranslations('common');
    const params = useParams<{ id: string }>();
    const invoiceId = params.id;
    const isNew = invoiceId === 'new';
    const router = useRouter();
    const { status: authStatus } = useSession();
    const queryClient = useQueryClient();
    const pdfLabels = usePosPdfLabels();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const posNote = usePosNote();

    useEffect(() => {
        if (authStatus !== 'loading' && !isAdmin) {
            router.replace(Routes.Pos.index);
        }
    }, [authStatus, isAdmin, router]);

    const {
        data: invoice,
        isLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ['invoice', invoiceId],
        queryFn: () => fetchInvoice(invoiceId),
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
    } = usePosDocument<InvoiceDetail, InvoiceForm, ModalState>({
        document: invoice,
        toForm: formFromInvoice,
        initialForm: () =>
            isNew
                ? {
                      client: null,
                      invoiceDate: todayInput(),
                      dueDate: '',
                      note: '',
                      withStampDuty: true,
                      lines: [newDraftLine()],
                  }
                : null,
    });

    const status = invoice?.status ?? 'DRAFT';
    const editable = isNew || status === 'DRAFT';
    const isCreditNote = invoice?.type === 'CREDIT_NOTE';
    const amountPaid = toAmount(invoice?.amountPaid);
    const hasPayments = (invoice?.payments.length ?? 0) > 0;

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['invoice', invoiceId] });
        void queryClient.invalidateQueries({ queryKey: ['invoices'] });
        void queryClient.invalidateQueries({ queryKey: ['sale-order'] });
    };

    const buildPayload = (): InvoiceInput | null => {
        if (!form) return null;
        const valid = !!form.client && !!form.invoiceDate && form.lines.length > 0 && form.lines.every(isDraftValid);
        if (!valid) {
            refuse(form.client ? t('invalidLines') : t('clientRequired'));
            return null;
        }
        return {
            clientId: form.client!.id,
            invoiceDate: form.invoiceDate,
            dueDate: form.dueDate || null,
            note: form.note.trim() || null,
            withStampDuty: form.withStampDuty,
            lines: form.lines.map(draftToInput),
        };
    };

    const saveMutation = useMutation({
        mutationFn: (payload: InvoiceInput) => (isNew ? createInvoice(payload) : updateInvoice(invoiceId, payload)),
        onSuccess: (saved) => {
            void queryClient.invalidateQueries({ queryKey: ['invoices'] });
            showSuccess(t('saved'));
            if (isNew) {
                router.replace(Routes.Pos.invoice(saved.id));
                return;
            }
            refresh();
        },
        onError,
    });

    const actionMutation = useMutation({
        mutationFn: async ({ action, payload }: { action: InvoiceAction; payload: InvoiceInput | null }) => {
            if (payload) await updateInvoice(invoiceId, payload);
            if (action === 'post') return postInvoice(invoiceId);
            if (action === 'draft') return resetInvoiceToDraft(invoiceId);
            if (action === 'credit-note') return createCreditNote(invoiceId);
            return cancelInvoice(invoiceId);
        },
        onSuccess: (result, { action }) => {
            refresh();
            closeModal();
            if (action === 'credit-note') {
                router.push(Routes.Pos.invoice(result.id));
                return;
            }
            const messages = { post: t('posted'), draft: t('resetDone'), cancel: t('cancelled') };
            showSuccess(messages[action]);
        },
        onError,
    });

    const deletePaymentMutation = useMutation({
        mutationFn: deleteInvoicePayment,
        onSuccess: () => {
            refresh();
            closeModal();
        },
        onError,
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteInvoice(invoiceId),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['invoices'] });
            closeModal();
            router.push(Routes.Pos.invoices);
        },
        onError,
    });

    const handleSave = () => {
        const payload = buildPayload();
        if (payload) saveMutation.mutate(payload);
    };

    const runAction = (action: InvoiceAction) => {
        let payload: InvoiceInput | null = null;
        if (action === 'post' && dirty) {
            payload = buildPayload();
            if (!payload) return;
        }
        actionMutation.mutate({ action, payload });
    };

    const requestAction = (action: 'post' | 'draft' | 'credit-note') => {
        // An invalid draft is reported before asking anything.
        if (action === 'post' && dirty && !buildPayload()) return;
        open({ type: action });
    };

    /** What is about to change: number, client and amount. */
    const documentSummary = () => {
        if (!invoice || !form) return '';
        const total = dirty
            ? round3(draftTotals(form.lines).total + (form.withStampDuty ? STAMP_DUTY : 0))
            : toAmount(invoice.total);
        const number = invoice.displayNumber === '/' ? t('draftNumber') : invoice.displayNumber;
        return [number, personName(form.client), formatMoney(total)].join(' · ');
    };

    const actionConfirmation = (action: 'post' | 'draft' | 'credit-note', title: string, description: string) => (
        <ConfirmationModal
            title={title}
            description={description}
            itemName={documentSummary()}
            submitBtnText={title}
            cancelBtnText={tCommon('cancel')}
            onSubmit={() => runAction(action)}
            isLoading={actionMutation.isPending}
            danger={action !== 'post'}
            icon={IconComponentsEnum.alert}
        />
    );

    const handlePrint = () => {
        if (!invoice) return;
        void print(async () => {
            const { printInvoicePdf } = await import('@/lib/pos-documents-pdf');
            await printInvoicePdf(invoice, pdfLabels);
        });
    };

    const confirmation = (
        title: string,
        description: string,
        onSubmit: () => void,
        loading: boolean,
        dismissText = tCommon('cancel'),
        itemName = documentSummary(),
    ) => (
        <ConfirmationModal
            title={title}
            description={description}
            submitBtnText={title}
            cancelBtnText={dismissText}
            onSubmit={onSubmit}
            isLoading={loading}
            danger
            icon={IconComponentsEnum.alert}
            itemName={itemName}
        />
    );

    const renderModal = () => {
        switch (modalState?.type) {
            case 'client':
                return (
                    <PosClientPickerModal selectedId={form?.client?.id} onSelect={(client) => patchForm({ client })} />
                );
            case 'post':
                return actionConfirmation('post', t('post'), t('postConfirm'));
            case 'draft':
                return actionConfirmation('draft', t('resetToDraft'), t('resetConfirm'));
            case 'credit-note':
                return actionConfirmation('credit-note', t('addCreditNote'), t('creditNoteConfirm'));
            case 'cancel':
                return confirmation(
                    t('cancelAction'),
                    t('cancelConfirm'),
                    () => runAction('cancel'),
                    actionMutation.isPending,
                    tCommon('return'),
                );
            case 'delete':
                return confirmation(
                    tCommon('delete'),
                    t('deleteConfirm'),
                    () => deleteMutation.mutate(),
                    deleteMutation.isPending,
                );
            case 'payment-delete':
                return confirmation(
                    tCommon('delete'),
                    t('deletePaymentConfirm'),
                    () => deletePaymentMutation.mutate(modalState.payment.id),
                    deletePaymentMutation.isPending,
                    undefined,
                    formatMoney(toAmount(modalState.payment.amount)),
                );
            default:
                return null;
        }
    };

    const busy = saveMutation.isPending || actionMutation.isPending || deletePaymentMutation.isPending;

    let title = t('newTitle');
    if (invoice) {
        const prefix = isCreditNote ? t('typeCREDIT_NOTE') : t('typeINVOICE');
        title = invoice.displayNumber === '/' ? `${prefix} ${t('draftNumber')}` : `${prefix} ${invoice.displayNumber}`;
    }

    const actions = (
        <>
            {!isNew && status === 'DRAFT' ? (
                <Button
                    id="invoice-post"
                    type={dirty ? EButtonType.secondary : EButtonType.primary}
                    size={EButtonSize.small}
                    text={t('post')}
                    disabled={busy}
                    onClick={() => requestAction('post')}
                />
            ) : null}
            {status === 'POSTED' && !isCreditNote ? (
                <Button
                    id="invoice-credit-note"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    text={t('addCreditNote')}
                    disabled={busy}
                    onClick={() => requestAction('credit-note')}
                />
            ) : null}
            {invoice ? (
                <PosPrintButton
                    id="invoice-print"
                    text={t('print')}
                    disabled={dirty}
                    printing={printing}
                    onClick={handlePrint}
                />
            ) : null}
            {invoice && !hasPayments ? (
                <Div className="flex flex-wrap gap-2 border-gray-200 sm:ms-4 sm:border-s sm:ps-4">
                    {status !== 'DRAFT' ? (
                        <Button
                            id="invoice-reset"
                            type={EButtonType.secondary}
                            size={EButtonSize.small}
                            text={t('resetToDraft')}
                            disabled={busy}
                            onClick={() => requestAction('draft')}
                        />
                    ) : null}
                    {status !== 'CANCELLED' ? (
                        <Button
                            id="invoice-cancel"
                            type={EButtonType.secondary}
                            size={EButtonSize.small}
                            text={t('cancel')}
                            disabled={busy}
                            onClick={() => open({ type: 'cancel' })}
                        />
                    ) : null}
                    {invoice && isAdmin && status !== 'POSTED' && !hasPayments ? (
                        <PosDeleteButton id="invoice-delete" disabled={busy} onClick={() => open({ type: 'delete' })} />
                    ) : null}
                </Div>
            ) : null}
        </>
    );

    const pipelineSteps = [
        { key: 'DRAFT', label: t('statusDRAFT') },
        { key: 'POSTED', label: t('statusPOSTED') },
    ];

    const stampDuty = editable ? (form?.withStampDuty ? STAMP_DUTY : 0) : toAmount(invoice?.stampDuty);

    const loading = !form || (!isNew && (isLoading || !invoice));

    const creditNote = invoice?.creditNotes.find((note) => note.status !== 'CANCELLED') ?? invoice?.creditNotes[0];

    if (authStatus === 'loading' || !isAdmin) {
        return null;
    }

    const stats =
        invoice && (invoice.saleOrder || invoice.subscription || invoice.reversedInvoice || creditNote) ? (
            <>
                {invoice.subscription ? (
                    <PosStatButton
                        icon={IconComponentsEnum.calendar}
                        value={formatSubscriptionNumber(invoice.subscription.number)}
                        label={t('subscriptionStat')}
                        onClick={() =>
                            discard.guard(() => router.push(Routes.Pos.subscription(invoice.subscription!.id)))
                        }
                    />
                ) : null}
                {invoice.saleOrder ? (
                    <PosStatButton
                        icon={IconComponentsEnum.shoppingCart}
                        value={formatSaleNumber(invoice.saleOrder.number)}
                        label={t('saleOrderStat')}
                        onClick={() => discard.guard(() => router.push(Routes.Pos.sale(invoice.saleOrder!.id)))}
                    />
                ) : null}
                {invoice.reversedInvoice ? (
                    <PosStatButton
                        icon={IconComponentsEnum.filetext}
                        value={formatInvoiceNumber(
                            invoice.reversedInvoice.type,
                            invoice.reversedInvoice.year,
                            invoice.reversedInvoice.sequence,
                        )}
                        label={t('originalInvoice')}
                        onClick={() => router.push(Routes.Pos.invoice(invoice.reversedInvoice!.id))}
                    />
                ) : null}
                {creditNote ? (
                    <PosStatButton
                        icon={IconComponentsEnum.rotate}
                        value={String(invoice.creditNotes.length)}
                        label={t('creditNotesStat')}
                        onClick={() => router.push(Routes.Pos.invoice(creditNote.id))}
                    />
                ) : null}
            </>
        ) : null;

    const badge =
        invoice?.status === 'POSTED' ? (
            <Badge
                id="invoice-payment-state"
                text={t(`payment${invoice.paymentState}`)}
                type={PAYMENT_STATE_BADGE[invoice.paymentState]}
                size={EBadgeSize.medium}
            />
        ) : null;

    return (
        <PosDocumentLayout
            id="invoice"
            section={t('title')}
            title={title}
            listHref={Routes.Pos.invoices}
            discard={discard}
            modal={modalPortal(renderModal())}
            failed={isError && !invoice}
            onRetry={() => void refetch()}
            loading={loading}
            actions={actions}
            steps={pipelineSteps}
            activeStep={status}
            cancelledLabel={status === 'CANCELLED' ? t('statusCANCELLED') : undefined}
            stats={stats}
            badge={badge}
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
                                    id="invoice-client"
                                    label={t('client')}
                                    placeholder={t('pickClient')}
                                    client={form.client}
                                    error={showErrors && !form.client}
                                    onClick={() => open({ type: 'client' })}
                                />
                            ) : (
                                <PosInfoRow label={t('client')} value={personName(invoice?.client)} />
                            )}
                            {invoice?.client.cin ? (
                                <PosInfoRow label={t('clientCin')} value={invoice.client.cin} />
                            ) : null}
                            {invoice?.client.taxId ? (
                                <PosInfoRow label={t('clientTaxId')} value={invoice.client.taxId} />
                            ) : null}
                            {editable ? (
                                <Div className="flex items-center justify-between gap-3 pt-1">
                                    <Div className="flex flex-col">
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-900"
                                            className="font-medium"
                                        >
                                            {t('withStampDuty')}
                                        </Label>
                                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                                            {t('withStampDutyHint', {
                                                value: formatMoney(STAMP_DUTY),
                                            })}
                                        </Label>
                                    </Div>
                                    <Toggle
                                        id="invoice-stamp-duty"
                                        label={t('withStampDuty')}
                                        checked={form.withStampDuty}
                                        onChange={(checked) => patchForm({ withStampDuty: checked })}
                                    />
                                </Div>
                            ) : null}
                        </Div>
                        <Div className="space-y-3">
                            {editable ? (
                                <Div className="grid gap-3 sm:grid-cols-2">
                                    <DatePickerField
                                        id="invoice-date"
                                        label={t('date')}
                                        value={form.invoiceDate}
                                        onChange={(invoiceDate) => patchForm({ invoiceDate })}
                                        error={showErrors && !form.invoiceDate}
                                        required
                                    />
                                    <DatePickerField
                                        id="invoice-due-date"
                                        label={t('dueDate')}
                                        value={form.dueDate}
                                        min={form.invoiceDate || undefined}
                                        onChange={(dueDate) => patchForm({ dueDate })}
                                    />
                                </Div>
                            ) : (
                                <>
                                    <PosInfoRow label={t('date')} value={formatPosDate(invoice?.invoiceDate)} />
                                    <PosInfoRow
                                        label={t('dueDate')}
                                        value={invoice?.dueDate ? formatPosDate(invoice.dueDate) : '—'}
                                    />
                                </>
                            )}
                        </Div>
                    </Div>

                    {editable && productsFailed ? <ErrorState onRetry={() => void refetchProducts()} /> : null}

                    <OrganismPosDocumentLines
                        lines={form.lines}
                        onChange={(lines) => patchForm({ lines })}
                        products={products?.data ?? []}
                        totalProducts={products?.meta?.total}
                        stampDuty={stampDuty}
                        amountPaid={invoice ? amountPaid : undefined}
                        readOnly={!editable}
                        showErrors={showErrors}
                    />

                    {editable ? (
                        <Input
                            id="invoice-note"
                            label={t('note')}
                            isTextArea
                            rows={3}
                            value={form.note}
                            onChange={(e) => patchForm({ note: e.target.value })}
                        />
                    ) : invoice?.note ? (
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color="text-gray-600"
                            className="block whitespace-pre-line"
                        >
                            {posNote(invoice.note)}
                        </Label>
                    ) : null}

                    {invoice && invoice.payments.length > 0 ? (
                        <Div className="space-y-2 border-t border-gray-100 pt-4">
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color="text-gray-900"
                                className="block font-semibold"
                            >
                                {t('payments')}
                            </Label>
                            {invoice.payments.map((payment) => (
                                <Div
                                    key={payment.id}
                                    className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2"
                                >
                                    <Div className="flex min-w-0 flex-col">
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900">
                                            {t('paidOn', {
                                                date: formatPosDate(payment.date),
                                                method: t(`method${payment.method}`),
                                            })}
                                        </Label>
                                        {payment.note || payment.createdBy ? (
                                            <Label
                                                variant={EVariantLabel.caption}
                                                color="text-gray-500"
                                                className="truncate"
                                            >
                                                {[
                                                    posNote(payment.note),
                                                    payment.createdBy ? personName(payment.createdBy) : null,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </Label>
                                        ) : null}
                                    </Div>
                                    <Div className="flex shrink-0 items-center gap-3">
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-900"
                                            className="font-semibold tabular-nums"
                                        >
                                            {formatMoney(toAmount(payment.amount))}
                                        </Label>
                                        {isAdmin && !payment.posOrderLineId ? (
                                            <IconButton
                                                icon={IconComponentsEnum.trash}
                                                label={tCommon('delete')}
                                                size={ESize.sm}
                                                color="text-gray-500"
                                                className="-my-2"
                                                onClick={() => open({ type: 'payment-delete', payment })}
                                            />
                                        ) : null}
                                    </Div>
                                </Div>
                            ))}
                        </Div>
                    ) : null}
                </>
            ) : null}
        </PosDocumentLayout>
    );
}
