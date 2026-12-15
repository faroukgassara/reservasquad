'use client';

import { useCallback, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import PosClientPickerModal from '@/components/Modals/PosClientPickerModal/PosClientPickerModal';
import PosInfoRow from '@/components/Organisms/Pos/PosInfoRow';
import PosStatButton from '@/components/Organisms/Pos/PosStatButton';
import PosStatusPipeline from '@/components/Organisms/Pos/PosStatusPipeline';
import Badge from '@/components/Primitives/Badge/Badge';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import PosRenewSubscriptionModal from '@/components/Modals/PosRenewSubscriptionModal/PosRenewSubscriptionModal';
import PosSubscriptionCardModal from '@/components/Modals/PosSubscriptionCardModal/PosSubscriptionCardModal';
import PosFormFooter from '@/components/Organisms/Pos/PosFormFooter';
import { useModal } from '@/contexts/ModalContext';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { usePosNote } from '@/hooks/usePosNote';
import { useToast } from '@/contexts/ToastContext';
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
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';

interface SubscriptionForm {
    client: PosClientRef | null;
    productId: string;
    startDate: string;
    unitPrice: string;
    discountType: DiscountType;
    discount: string;
    note: string;
}

type ModalState = 'client' | 'renew' | 'cancel' | 'delete' | 'card' | null;

function parseNumber(value: string): number {
    return Number(value.replace(',', '.'));
}

const DISCOUNT_TYPES: DiscountType[] = ['PERCENT', 'AMOUNT'];

function formatPercent(value: number): string {
    return `${value.toLocaleString('fr-TN', { maximumFractionDigits: 2 })} %`;
}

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
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const pdfLabels = usePosPdfLabels();
    const [modalState, setModalState] = useState<ModalState>(null);
    const { openModal, closeModal, modalPortal } = useModal({ closeCallBack: () => setModalState(null) });
    const [form, setForm] = useState<SubscriptionForm | null>(() =>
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
    );
    const [dirty, setDirty] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const discard = useLeaveGuard(dirty);
    const posNote = usePosNote();

    const { data: subscription, isLoading, isError, refetch } = useQuery({
        queryKey: ['subscription', subscriptionId],
        queryFn: () => fetchSubscription(subscriptionId),
        enabled: !isNew,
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

    const { data: products, isLoading: productsLoading, isError: productsFailed, refetch: refetchProducts } = useQuery({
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

    const [syncedSubscription, setSyncedSubscription] = useState<SubscriptionDetail>();
    if (subscription && subscription !== syncedSubscription) {
        setSyncedSubscription(subscription);
        setForm(formFromSubscription(subscription));
        setDirty(false);
        setShowErrors(false);
    }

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
    const hasRegisterPayments = !!(
        subscription && toAmount(subscription.amountPaid) > 0 && !isRewardPass
    );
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
                ? subscriptionEndDate(form.startDate, selectedProduct.subscriptionDuration, selectedProduct.subscriptionUnit)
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

    const patchForm = (patch: Partial<SubscriptionForm>) => {
        setForm((current) => (current ? { ...current, ...patch } : current));
        setDirty(true);
    };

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

    const open = useCallback(
        (state: NonNullable<ModalState>) => {
            setModalState(state);
            openModal();
        },
        [openModal],
    );

    const onError = (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR });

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
            setShowErrors(true);
            let message = t('clientRequired');
            if (form.client) message = pricesValid && !discountValid ? t('invalidDiscount') : t('invalidForm');
            openToast(tCommon('error'), message, { type: EToastType.ERROR });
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
            openToast(tCommon('success'), t('saved'), { type: EToastType.SUCCESS });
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
            openToast(tCommon('success'), t('cancelled'), { type: EToastType.SUCCESS });
            closeModal();
        },
        onError,
    });

    const renewMutation = useMutation({
        mutationFn: (startDate: string) => renewSubscription(subscriptionId, startDate),
        onSuccess: (renewal) => {
            refresh();
            closeModal();
            openToast(tCommon('success'), t('renewed'), { type: EToastType.SUCCESS });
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


    const handlePrint = async () => {
        if (!subscription) return;
        setPrinting(true);
        try {
            const { printSubscriptionPdf } = await import('@/lib/pos-documents-pdf');
            await printSubscriptionPdf(subscription, pdfLabels);
        } catch (err) {
            onError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setPrinting(false);
        }
    };

    const handleProductChange = (productId: string) => {
        const product = productList.find((item) => item.id === productId);
        patchForm({ productId, ...(product && { unitPrice: String(toAmount(product.price)) }) });
    };

    const renderModal = () => {
        if (modalState === 'client') {
            return (
                <PosClientPickerModal
                    selectedId={form?.client?.id}
                    onSelect={(client) => patchForm({ client })}
                />
            );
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
                    itemName={subscription ? `${formatSubscriptionNumber(subscription.number)} · ${personName(subscription.client)}` : undefined}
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
                    itemName={subscription ? `${formatSubscriptionNumber(subscription.number)} · ${personName(subscription.client)}` : undefined}
                />
            );
        }
        return null;
    };

    const backButton = (
        <Button
            id="subscription-back"
            type={EButtonType.tertiary}
            size={EButtonSize.medium}
            iconPosition="only"
            icon={{ name: IconComponentsEnum.arrowLeft, size: ESize.md, color: 'text-primary-600' }}
            onClick={() => discard.guard(() => router.push(Routes.Pos.subscriptions))}
            aria-label={tCommon('back')}
            className="mt-0.5 shrink-0 border-none bg-gray-100 hover:bg-gray-100 hover:opacity-70"
        />
    );

    const busy =
        saveMutation.isPending ||
        renewMutation.isPending ||
        cancelMutation.isPending;
    const title = subscription ? formatSubscriptionNumber(subscription.number) : t('newTitle');

    const actionButtons = (
        <Div className="flex flex-wrap gap-2">
            {subscription ? (
                <Button
                    id="subscription-print"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.printer, size: ESize.sm, color: 'text-primary-500' }}
                    text={t('print')}
                    disabled={dirty}
                    isLoading={printing}
                    loadingText={tCommon('preparing')}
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
                <Button
                    id="subscription-delete"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.trash, size: ESize.sm, color: 'text-danger-600' }}
                    text={tCommon('delete')}
                    disabled={busy}
                    onClick={() => open('delete')}
                />
            ) : null}
        </Div>
    );

    const pipelineSteps = [
        { key: 'ACTIVE', label: t('statusACTIVE') },
        { key: 'EXPIRED', label: t('statusEXPIRED') },
    ];

    const productOptions = productList.map((product) => ({ value: product.id, label: product.name }));
    if (subscription && form?.productId && !productOptions.some((option) => option.value === form.productId)) {
        productOptions.unshift({ value: form.productId, label: subscription.productName });
    }

    const durationLabel = selectedProduct?.subscriptionDuration && selectedProduct.subscriptionUnit
        ? tProducts('durationValue', {
              count: selectedProduct.subscriptionDuration,
              unit: tProducts(`unit${selectedProduct.subscriptionUnit}`),
          })
        : subscription
          ? tProducts('durationValue', { count: subscription.duration, unit: tProducts(`unit${subscription.unit}`) })
          : '—';
    let productHint: string | undefined;
    if (productList.length === 0 && !productsFailed && !productsLoading) productHint = t('noSubscriptionProducts');
    else if (selectedProduct) productHint = t('durationHint', { value: durationLabel });

    const loading = !form || (!isNew && (isLoading || !subscription));

    return (
        <>
            {discard.dialog}
            {modalPortal(renderModal())}
            <LayoutWrapper
                title={t('title')}
                subTitle={title}
                leftActions={backButton}
                mainSection={
                    isError && !subscription ? (
                        <ErrorState onRetry={() => void refetch()} />
                    ) : loading || !form || !preview ? (
                        <Div className="flex min-h-48 items-center justify-center py-16">
                            <Spinner color="text-primary-500" size={ESize.lg} />
                        </Div>
                    ) : (
                        <Div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
                            <Div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                                {actionButtons}
                                {status === 'CANCELLED' ? (
                                    <Badge
                                        id="subscription-status"
                                        text={t('statusCANCELLED')}
                                        type={SUBSCRIPTION_STATUS_BADGE.CANCELLED}
                                        size={EBadgeSize.medium}
                                    />
                                ) : (
                                    <PosStatusPipeline
                                        steps={pipelineSteps}
                                        active={displayStatus === 'EXPIRING' ? 'ACTIVE' : displayStatus}
                                    />
                                )}
                            </Div>

                            {subscription?.renewedFrom || subscription?.renewal ? (
                                <Div className="flex flex-col justify-end border-b border-gray-100 sm:flex-row">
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
                                </Div>
                            ) : null}

                            <Div className="space-y-5 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-5">
                                <Div className="flex flex-wrap items-center gap-3">
                                    <Label as="h2" variant={EVariantLabel.h3} color="text-gray-900" className="break-all">
                                        {title}
                                    </Label>
                                    {subscription && (displayStatus === 'EXPIRING' || displayStatus === 'EXPIRED') ? (
                                        <Badge
                                            id="subscription-period-status"
                                            text={t(`status${displayStatus}`)}
                                            type={SUBSCRIPTION_STATUS_BADGE[displayStatus]}
                                            size={EBadgeSize.small}
                                        />
                                    ) : null}
                                </Div>

                                {editable ? (
                                    <Div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
                                        <Div className="flex flex-col">
                                            <Label className="mb-1.5" variant={EVariantLabel.bodySmall} color="text-gray-900">
                                                {t('client')}
                                                <Label color="text-primary-500" className="align-middle" variant={EVariantLabel.bodySmall}>
                                                    *
                                                </Label>
                                            </Label>
                                            <Button
                                                id="subscription-client"
                                                type={EButtonType.secondary}
                                                size={EButtonSize.medium}
                                                iconPosition="left"
                                                icon={{
                                                    name: IconComponentsEnum.user,
                                                    size: ESize.sm,
                                                    color: showErrors && !form.client ? 'text-danger-600' : 'text-primary-500',
                                                }}
                                                text={form.client ? personName(form.client) : t('pickClient')}
                                                isLoading={presetLoading}
                                                onClick={() => open('client')}
                                                className="w-full justify-start"
                                            />
                                        </Div>
                                        {productsFailed ? (
                                            <ErrorState onRetry={() => void refetchProducts()} />
                                        ) : null}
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
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="block whitespace-pre-line">
                                        {posNote(subscription.note)}
                                    </Label>
                                ) : null}
                            </Div>

                            {editable ? (
                                <PosFormFooter
                                    id="subscription"
                                    onCancel={() => discard.guard(() => router.push(Routes.Pos.subscriptions))}
                                    dirty={dirty}
                                    onSave={handleSave}
                                    isSaving={saveMutation.isPending}
                                    disabled={busy || !(isNew || dirty)}
                                />
                            ) : null}
                        </Div>
                    )
                }
            />
        </>
    );
}
