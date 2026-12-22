'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import PosClientPickerModal from '@/components/Modals/PosClientPickerModal/PosClientPickerModal';
import PosInfoRow from '@/components/Organisms/Pos/PosInfoRow';
import PosStatButton from '@/components/Organisms/Pos/PosStatButton';
import Badge from '@/components/Primitives/Badge/Badge';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import PosRenewSubscriptionModal from '@/components/Modals/PosRenewSubscriptionModal/PosRenewSubscriptionModal';
import PosSubscriptionCardModal from '@/components/Modals/PosSubscriptionCardModal/PosSubscriptionCardModal';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { usePosNote } from '@/hooks/usePosNote';
import { useAuthorization } from '@/hooks/useAuthorization';
import { usePosPdfLabels } from '@/hooks/usePosPdfLabels';
import { fetchCreditClient } from '@/lib/credit-api';
import { formatMoney } from '@/lib/daily-income-api';
import {
    cancelSubscription,
    createSubscription,
    deleteSubscription,
    fetchPosProducts,
    fetchSubscription,
    formatPosDate,
    formatSubscriptionNumber,
    personName,
    renewSubscription,
    round3,
    subscriptionDisplayStatus,
    subscriptionEndDate,
    toAmount,
    toDateInput,
    todayInput,
    updateSubscription,
    type DiscountType,
    type PosClientRef,
    type PosProduct,
    type SubscriptionDetail,
    type SubscriptionInput,
} from '@/lib/pos-api';
import { SUBSCRIPTION_STATUS_BADGE } from '@/lib/pos-documents';
import { Routes } from '@/lib/routes';
import {
    EBadgeSize,
    EButtonSize,
    EButtonType,
    EInputType,
    ESize,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';
import { formatPercent } from '@/lib/format';
import { usePosDocument } from '@/hooks/usePosDocument';
import PosDocumentLayout from '@/components/Organisms/Pos/PosDocumentLayout';
import PosClientField from '@/components/Organisms/Pos/PosClientField';
import { PosDeleteButton, PosPrintButton } from '@/components/Organisms/Pos/PosDocumentActions';

interface SubscriptionForm {
    client: PosClientRef | null;
    productId: string;
    startDate: string;
    unitPrice: string;
    discountType: DiscountType;
    discount: string;
    note: string;
}

type ModalState = 'client' | 'renew' | 'cancel' | 'delete' | 'card';

function parseNumber(value: string): number {
    return Number(value.replace(',', '.'));
}

const DISCOUNT_TYPES: DiscountType[] = ['PERCENT', 'AMOUNT'];

function isDiscountValid(form: SubscriptionForm): boolean {
    const discount = parseNumber(form.discount || '0');
    const max = form.discountType === 'AMOUNT' ? parseNumber(form.unitPrice) || 0 : 100;
    return Number.isFinite(discount) && discount >= 0 && discount <= max;
}

function discountedPrice(unitPrice: number, discountType: DiscountType, discount: number): number {
    return discountType === 'AMOUNT' ? round3(unitPrice - discount) : round3(unitPrice * (1 - discount / 100));
}

function formFromSubscription(subscription: SubscriptionDetail): SubscriptionForm {
    return {
        client: subscription.client,
        productId: subscription.productId ?? '',
        startDate: toDateInput(subscription.startDate),
        unitPrice: String(toAmount(subscription.unitPrice)),
        discountType: subscription.discountType,
        discount: String(
            toAmount(subscription.discountType === 'AMOUNT' ? subscription.discountAmount : subscription.discountPct),
        ),
        note: subscription.note ?? '',
    };
}

export default function PosSubscriptionPage() {
    const t = useTranslations('pos.subscriptions');
    const tProducts = useTranslations('pos.products');
    const tCommon = useTranslations('common');
    const params = useParams<{ id: string }>();
    const subscriptionId = params.id;
    const isNew = subscriptionId === 'new';
    const router = useRouter();
    const searchParams = useSearchParams();
    const queryClient = useQueryClient();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const pdfLabels = usePosPdfLabels();
    const posNote = usePosNote();

    const {
        data: subscription,
        isLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ['subscription', subscriptionId],
        queryFn: () => fetchSubscription(subscriptionId),
        enabled: !isNew,
    });

    const {
        form,
        setForm,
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
    } = usePosDocument<SubscriptionDetail, SubscriptionForm, ModalState>({
        document: subscription,
        toForm: formFromSubscription,
        initialForm: () =>
            isNew
                ? {
                      client: null,
                      productId: '',
                      startDate: todayInput(),
                      unitPrice: '',
                      discountType: 'PERCENT',
                      discount: '0',
                      note: '',
                  }
                : null,
    });

    const presetClientId = isNew ? searchParams.get('client') : null;
    const { data: presetClient, isLoading: presetLoading } = useQuery({
        queryKey: ['credit-client', presetClientId],
        queryFn: () => fetchCreditClient(presetClientId!),
        enabled: !!presetClientId,
    });

    const [syncedPresetClient, setSyncedPresetClient] = useState<typeof presetClient>();
    if (presetClient && presetClient !== syncedPresetClient) {
        setSyncedPresetClient(presetClient);
        setForm((current) => (current && !current.client ? { ...current, client: presetClient } : current));
    }

    const {
        data: products,
        isLoading: productsLoading,
        isError: productsFailed,
        refetch: refetchProducts,
    } = useQuery({
        queryKey: ['pos-products', 'subscriptions'],
        // The dropdown has to offer every plan, not only the first page.
        queryFn: async () => {
            const fetchPage = (page: number) => fetchPosProducts({ page, perPage: 100, subscription: true });
            const first = await fetchPage(1);
            const pages = Math.ceil(first.meta.total / 100);
            const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => fetchPage(i + 2)));
            return { ...first, data: [first, ...rest].flatMap((result) => result.data) };
        },
    });
    const productList = useMemo(() => products?.data ?? [], [products]);

    const status = subscription?.status ?? 'ACTIVE';
    const displayStatus = subscription ? subscriptionDisplayStatus(subscription) : 'ACTIVE';
    const hasPostedInvoice = !!subscription?.invoices.some(
        (invoice) => invoice.type === 'INVOICE' && invoice.status === 'POSTED',
    );
    const paidWithPoints = subscription?.note === 'ESPACE_REWARD';
    // Attendance rewards are prepaid too: their "amount paid" never came through the register.
    const isRewardPass =
        paidWithPoints ||
        subscription?.note === 'ESPACE_PRESENCE_REWARD' ||
        subscription?.note === 'ESPACE_WHEEL_REWARD';
    const hasRegisterPayments = !!(subscription && toAmount(subscription.amountPaid) > 0 && !isRewardPass);
    const hasPayments = hasRegisterPayments || isRewardPass;
    const editable = isNew || (status !== 'CANCELLED' && !hasPostedInvoice && !hasPayments);

    const selectedProduct: PosProduct | undefined = productList.find((product) => product.id === form?.productId);

    const preview = useMemo(() => {
        if (!form) return null;
        const unitPrice = parseNumber(form.unitPrice) || 0;
        const discounted = discountedPrice(unitPrice, form.discountType, parseNumber(form.discount) || 0);
        const total = editable || !subscription ? discounted : toAmount(subscription.total);
        const endDate =
            selectedProduct?.subscriptionDuration && selectedProduct.subscriptionUnit && form.startDate
                ? subscriptionEndDate(
                      form.startDate,
                      selectedProduct.subscriptionDuration,
                      selectedProduct.subscriptionUnit,
                  )
                : toDateInput(subscription?.endDate);
        return { unitPrice, discount: round3(unitPrice - discounted), total, endDate };
    }, [editable, form, selectedProduct, subscription]);

    const discountValid = !form || isDiscountValid(form);
    let discountHint: string | undefined;
    if (!discountValid) discountHint = t('invalidDiscount');
    else if (form && preview && preview.discount > 0 && preview.unitPrice > 0) {
        discountHint = t('discountHint', {
            value:
                form.discountType === 'AMOUNT'
                    ? formatPercent((preview.discount / preview.unitPrice) * 100)
                    : `- ${formatMoney(preview.discount)}`,
        });
    }

    const handleDiscountTypeChange = (discountType: DiscountType) => {
        if (!form || discountType === form.discountType) return;
        const unitPrice = parseNumber(form.unitPrice) || 0;
        const value = parseNumber(form.discount) || 0;
        let discount = 0;
        if (unitPrice > 0 && value > 0) {
            discount =
                discountType === 'AMOUNT'
                    ? round3((unitPrice * Math.min(value, 100)) / 100)
                    : Math.round((Math.min(value, unitPrice) / unitPrice) * 10000) / 100;
        }
        patchForm({ discountType, discount: String(discount) });
    };

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['subscription', subscriptionId] });
        void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
    };

    const buildPayload = (): SubscriptionInput | null => {
        if (!form) return null;
        const unitPrice = parseNumber(form.unitPrice);
        const discount = parseNumber(form.discount || '0');
        const isAmount = form.discountType === 'AMOUNT';
        const pricesValid = Number.isFinite(unitPrice) && unitPrice >= 0;
        if (!form.client || !form.productId || !form.startDate || !pricesValid || !discountValid) {
            let message = t('clientRequired');
            if (form.client) message = pricesValid && !discountValid ? t('invalidDiscount') : t('invalidForm');
            refuse(message);
            return null;
        }
        return {
            clientId: form.client.id,
            productId: form.productId,
            startDate: form.startDate,
            unitPrice,
            discountType: form.discountType,
            discountPct: isAmount ? 0 : discount,
            discountAmount: isAmount ? discount : 0,
            note: form.note.trim() || null,
        };
    };

    const saveMutation = useMutation({
        mutationFn: (payload: SubscriptionInput) =>
            isNew ? createSubscription(payload) : updateSubscription(subscriptionId, payload),
        onSuccess: (saved) => {
            void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
            showSuccess(t('saved'));
            if (isNew) {
                router.replace(Routes.Pos.subscription(saved.id));
                return;
            }
            refresh();
        },
        onError,
    });

    const cancelMutation = useMutation({
        mutationFn: () => cancelSubscription(subscriptionId),
        onSuccess: () => {
            refresh();
            void queryClient.invalidateQueries({ queryKey: ['invoices'] });
            showSuccess(t('cancelled'));
            closeModal();
        },
        onError,
    });

    const renewMutation = useMutation({
        mutationFn: (startDate: string) => renewSubscription(subscriptionId, startDate),
        onSuccess: (renewal) => {
            refresh();
            closeModal();
            showSuccess(t('renewed'));
            router.push(Routes.Pos.subscription(renewal.id));
        },
        onError,
    });

    const deleteMutation = useMutation({
        mutationFn: () => deleteSubscription(subscriptionId),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
            closeModal();
            router.push(Routes.Pos.subscriptions);
        },
        onError,
    });

    const handleSave = () => {
        const payload = buildPayload();
        if (payload) saveMutation.mutate(payload);
    };

    const handlePrint = () => {
        if (!subscription) return;
        void print(async () => {
            const { printSubscriptionPdf } = await import('@/lib/pos-documents-pdf');
            await printSubscriptionPdf(subscription, pdfLabels);
        });
    };

    const handleProductChange = (productId: string) => {
        const product = productList.find((item) => item.id === productId);
        patchForm({ productId, ...(product && { unitPrice: String(toAmount(product.price)) }) });
    };

    const renderModal = () => {
        if (modalState === 'client') {
            return <PosClientPickerModal selectedId={form?.client?.id} onSelect={(client) => patchForm({ client })} />;
        }
        if (modalState === 'renew' && subscription) {
            return (
                <PosRenewSubscriptionModal
                    subscription={subscription}
                    onSubmit={async (startDate) => {
                        await renewMutation.mutateAsync(startDate).catch(() => undefined);
                    }}
                    isLoading={renewMutation.isPending}
                />
            );
        }
        if (modalState === 'card' && subscription) {
            return <PosSubscriptionCardModal subscription={subscription} />;
        }
        if (modalState === 'cancel') {
            return (
                <ConfirmationModal
                    title={t('cancel')}
                    description={t('cancelConfirm')}
                    submitBtnText={t('cancel')}
                    cancelBtnText={tCommon('return')}
                    onSubmit={() => cancelMutation.mutate()}
                    isLoading={cancelMutation.isPending}
                    danger
                    icon={IconComponentsEnum.alert}
                    itemName={
                        subscription
                            ? `${formatSubscriptionNumber(subscription.number)} · ${personName(subscription.client)}`
                            : undefined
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
                        subscription
                            ? `${formatSubscriptionNumber(subscription.number)} · ${personName(subscription.client)}`
                            : undefined
                    }
                />
            );
        }
        return null;
    };

    const busy = saveMutation.isPending || renewMutation.isPending || cancelMutation.isPending;
    const title = subscription ? formatSubscriptionNumber(subscription.number) : t('newTitle');

    const actions = (
        <>
            {subscription ? (
                <PosPrintButton
                    id="subscription-print"
                    text={t('print')}
                    disabled={dirty}
                    printing={printing}
                    onClick={handlePrint}
                />
            ) : null}
            {subscription && status === 'ACTIVE' ? (
                <Button
                    id="subscription-card"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.userCheck, size: ESize.sm, color: 'text-primary-500' }}
                    text={t('card')}
                    onClick={() => open('card')}
                />
            ) : null}
            {subscription && status === 'ACTIVE' && !subscription.renewal ? (
                <Button
                    id="subscription-renew"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.rotate, size: ESize.sm, color: 'text-primary-500' }}
                    text={t('renew')}
                    isLoading={renewMutation.isPending}
                    loadingText={tCommon('processing')}
                    disabled={busy}
                    onClick={() => open('renew')}
                />
            ) : null}
            {subscription && status !== 'CANCELLED' && !hasPostedInvoice ? (
                <Button
                    id="subscription-cancel"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    text={t('cancel')}
                    disabled={busy}
                    onClick={() => open('cancel')}
                />
            ) : null}
            {subscription && isAdmin && !hasPostedInvoice && !hasPayments ? (
                <PosDeleteButton id="subscription-delete" disabled={busy} onClick={() => open('delete')} />
            ) : null}
        </>
    );

    const pipelineSteps = [
        { key: 'ACTIVE', label: t('statusACTIVE') },
        { key: 'EXPIRED', label: t('statusEXPIRED') },
    ];

    const productOptions = productList.map((product) => ({ value: product.id, label: product.name }));
    if (subscription && form?.productId && !productOptions.some((option) => option.value === form.productId)) {
        productOptions.unshift({ value: form.productId, label: subscription.productName });
    }

    const durationLabel =
        selectedProduct?.subscriptionDuration && selectedProduct.subscriptionUnit
            ? tProducts('durationValue', {
                  count: selectedProduct.subscriptionDuration,
                  unit: tProducts(`unit${selectedProduct.subscriptionUnit}`),
              })
            : subscription
              ? tProducts('durationValue', {
                    count: subscription.duration,
                    unit: tProducts(`unit${subscription.unit}`),
                })
              : '—';
    let productHint: string | undefined;
    if (productList.length === 0 && !productsFailed && !productsLoading) productHint = t('noSubscriptionProducts');
    else if (selectedProduct) productHint = t('durationHint', { value: durationLabel });

    const loading = !form || (!isNew && (isLoading || !subscription));

    const stats =
        subscription?.renewedFrom || subscription?.renewal ? (
            <>
                {subscription.renewedFrom ? (
                    <PosStatButton
                        icon={IconComponentsEnum.arrowLeft}
                        value={formatSubscriptionNumber(subscription.renewedFrom.number)}
                        label={t('renewedFromStat')}
                        onClick={() => router.push(Routes.Pos.subscription(subscription.renewedFrom!.id))}
                    />
                ) : null}
                {subscription.renewal ? (
                    <PosStatButton
                        icon={IconComponentsEnum.rotate}
                        value={formatSubscriptionNumber(subscription.renewal.number)}
                        label={t('renewalStat')}
                        onClick={() => router.push(Routes.Pos.subscription(subscription.renewal!.id))}
                    />
                ) : null}
            </>
        ) : null;

    const badge =
        subscription && (displayStatus === 'EXPIRING' || displayStatus === 'EXPIRED') ? (
            <Badge
                id="subscription-period-status"
                text={t(`status${displayStatus}`)}
                type={SUBSCRIPTION_STATUS_BADGE[displayStatus]}
                size={EBadgeSize.small}
            />
        ) : null;

    return (
        <PosDocumentLayout
            id="subscription"
            section={t('title')}
            title={title}
            listHref={Routes.Pos.subscriptions}
            discard={discard}
            modal={modalPortal(renderModal())}
            failed={isError && !subscription}
            onRetry={() => void refetch()}
            loading={loading}
            actions={actions}
            steps={pipelineSteps}
            activeStep={displayStatus === 'EXPIRING' ? 'ACTIVE' : displayStatus}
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
            {form && preview ? (
                <>
                    {editable ? (
                        <Div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
                            <PosClientField
                                id="subscription-client"
                                label={t('client')}
                                placeholder={t('pickClient')}
                                client={form.client}
                                error={showErrors && !form.client}
                                isLoading={presetLoading}
                                required
                                onClick={() => open('client')}
                            />
                            {productsFailed ? <ErrorState onRetry={() => void refetchProducts()} /> : null}
                            <Dropdown
                                label={t('product')}
                                placeholder={t('pickProduct')}
                                options={productOptions}
                                isLoading={productsLoading}
                                value={form.productId}
                                onChange={(value) => handleProductChange(String(value))}
                                searchable
                                required
                                error={showErrors && !form.productId}
                                hintText={productHint}
                            />
                            <DatePickerField
                                id="subscription-start"
                                label={t('startDate')}
                                value={form.startDate}
                                onChange={(startDate) => patchForm({ startDate })}
                                required
                                error={showErrors && !form.startDate}
                            />
                            <DatePickerField
                                id="subscription-end"
                                label={t('endDate')}
                                value={preview.endDate}
                                disabled
                                hintText={t('endDateHint')}
                            />
                            <Input
                                id="subscription-price"
                                label={t('unitPrice')}
                                type={EInputType.number}
                                value={form.unitPrice}
                                onChange={(e) => patchForm({ unitPrice: e.target.value })}
                                required
                            />
                            <Input
                                id="subscription-discount"
                                label={t('discount')}
                                type={EInputType.number}
                                placeholder="0"
                                value={form.discount}
                                onChange={(e) => patchForm({ discount: e.target.value })}
                                error={showErrors && !discountValid}
                                hintText={discountHint}
                                suffix={
                                    <Div role="radiogroup" className="flex gap-0.5 rounded-lg bg-gray-100 p-0.5">
                                        {DISCOUNT_TYPES.map((discountType) => {
                                            const active = form.discountType === discountType;
                                            return (
                                                <button
                                                    key={discountType}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={active}
                                                    onClick={() => handleDiscountTypeChange(discountType)}
                                                    className={
                                                        active
                                                            ? 'h-9 min-w-10 cursor-pointer rounded-md bg-white px-2 shadow-sm sm:h-7 sm:min-w-9'
                                                            : 'h-9 min-w-10 cursor-pointer rounded-md px-2 hover:bg-gray-200 sm:h-7 sm:min-w-9'
                                                    }
                                                >
                                                    <Label
                                                        variant={EVariantLabel.bodySmall}
                                                        color={active ? 'text-primary-600' : 'text-gray-500'}
                                                        className="font-semibold"
                                                    >
                                                        {t(`discountType${discountType}`)}
                                                    </Label>
                                                </button>
                                            );
                                        })}
                                    </Div>
                                }
                            />
                        </Div>
                    ) : (
                        <Div className="grid gap-x-10 gap-y-3 lg:grid-cols-2">
                            <Div className="space-y-3">
                                <PosInfoRow label={t('client')} value={personName(subscription?.client)} />
                                {subscription?.client.phone ? (
                                    <PosInfoRow label={t('phone')} value={subscription.client.phone} />
                                ) : null}
                                <PosInfoRow label={t('product')} value={subscription?.productName ?? '—'} />
                                <PosInfoRow label={t('duration')} value={durationLabel} />
                            </Div>
                            <Div className="space-y-3">
                                <PosInfoRow label={t('startDate')} value={formatPosDate(subscription?.startDate)} />
                                <PosInfoRow label={t('endDate')} value={formatPosDate(subscription?.endDate)} />
                                <PosInfoRow
                                    label={t('unitPrice')}
                                    value={formatMoney(toAmount(subscription?.unitPrice))}
                                />
                                {preview.discount > 0 ? (
                                    <PosInfoRow
                                        label={t('discount')}
                                        value={
                                            form.discountType === 'AMOUNT'
                                                ? formatMoney(preview.discount)
                                                : formatPercent(parseNumber(form.discount))
                                        }
                                    />
                                ) : null}
                            </Div>
                        </Div>
                    )}

                    <Div className="flex justify-end">
                        <Div className="w-full max-w-xs space-y-1 border-t border-gray-100 pt-3">
                            {preview.discount > 0 ? (
                                <>
                                    <PosInfoRow label={t('unitPrice')} value={formatMoney(preview.unitPrice)} />
                                    <PosInfoRow label={t('discount')} value={`- ${formatMoney(preview.discount)}`} />
                                </>
                            ) : null}
                            <Div
                                className={
                                    preview.discount > 0
                                        ? 'flex items-center justify-between border-t border-gray-100 pt-2'
                                        : 'flex items-center justify-between'
                                }
                            >
                                <Label variant={EVariantLabel.subtitle} color="text-gray-900">
                                    {t('total')}
                                </Label>
                                <Label variant={EVariantLabel.subtitle} color="text-gray-900" className="tabular-nums">
                                    {formatMoney(preview.total)}
                                </Label>
                            </Div>
                            {subscription && toAmount(subscription.amountPaid) > 0 ? (
                                <>
                                    <PosInfoRow
                                        label={paidWithPoints ? t('paidWithPoints') : t('paidAtRegister')}
                                        value={
                                            paidWithPoints
                                                ? t('paidWithPointsValue', {
                                                      amount: formatMoney(toAmount(subscription.amountPaid)),
                                                  })
                                                : formatMoney(toAmount(subscription.amountPaid))
                                        }
                                    />
                                    <PosInfoRow
                                        label={t('amountDue')}
                                        value={formatMoney(
                                            round3(toAmount(subscription.total) - toAmount(subscription.amountPaid)),
                                        )}
                                    />
                                </>
                            ) : null}
                        </Div>
                    </Div>

                    {editable && posNote(form.note) === form.note ? (
                        <Input
                            id="subscription-note"
                            label={t('note')}
                            isTextArea
                            rows={3}
                            value={form.note}
                            onChange={(e) => patchForm({ note: e.target.value })}
                        />
                    ) : subscription?.note ? (
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color="text-gray-600"
                            className="block whitespace-pre-line"
                        >
                            {posNote(subscription.note)}
                        </Label>
                    ) : null}
                </>
            ) : null}
        </PosDocumentLayout>
    );
}
