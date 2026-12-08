'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import OrganismPosOrderPanel from '@/components/Organisms/Pos/OrganismPosOrderPanel';
import OrganismPosPaymentScreen from '@/components/Organisms/Pos/OrganismPosPaymentScreen';
import OrganismPosProductGrid from '@/components/Organisms/Pos/OrganismPosProductGrid';
import OrganismPosReceiptScreen from '@/components/Organisms/Pos/OrganismPosReceiptScreen';
import OrganismPosRegisterBar from '@/components/Organisms/Pos/OrganismPosRegisterBar';
import PosClientPickerModal from '@/components/Modals/PosClientPickerModal/PosClientPickerModal';
import PosCloseSessionModal from '@/components/Modals/PosCloseSessionModal/PosCloseSessionModal';
import PosCreditPaymentModal from '@/components/Modals/PosCreditPaymentModal/PosCreditPaymentModal';
import PosDocumentPickerModal, {
    type DocumentPaymentKind,
    type PayableDocument,
} from '@/components/Modals/PosDocumentPickerModal/PosDocumentPickerModal';
import PosPresenceModal from '@/components/Modals/PosPresenceModal/PosPresenceModal';
import PosMembershipsModal from '@/components/Modals/PosMembershipsModal/PosMembershipsModal';
import PosSessionOrdersModal from '@/components/Modals/PosSessionOrdersModal/PosSessionOrdersModal';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { cartLineTotal, PosCartProvider, usePosCart } from '@/contexts/PosCartContext';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { classifyPosScan, useHidScanner } from '@/hooks/useHidScanner';
import { EButtonSize, EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { formatMoney } from '@/lib/daily-income-api';
import {
    checkInMembershipCard,
    claimPassQr,
    closePosSession,
    createPosOrder,
    PosSaleError,
    formatOrderNumber,
    fetchAvailablePosProducts,
    fetchCurrentPosSession,
    fetchInvoices,
    fetchPosCategories,
    fetchPosOrders,
    fetchSaleOrder,
    fetchSaleOrders,
    fetchSubscriptions,
    personName,
    posProductMatchesCode,
    round3,
    toAmount,
    type PosOrderDetail,
    type PosPaymentMethod,
    type PosSession,
} from '@/lib/pos-api';
import {
    afficherTotal,
    connecterAfficheur,
    isAfficheurConnected,
    reconnecterAfficheur,
    setAfficheurConnectionLostHandler,
} from '@/lib/pos-afficheur';
import { Routes } from '@/lib/routes';

type RegisterScreen = 'products' | 'payment' | 'receipt';
type MobileView = 'products' | 'order';

const SCAN_CAPTURE_ID = 'pos-pass-qr-capture';
const FORM_FIELD_SELECTOR = 'input, textarea, select, [contenteditable="true"]';

function formFieldFrom(target: EventTarget | Element | null): HTMLElement | null {
    if (!(target instanceof Element)) return null;
    const field = target.closest(FORM_FIELD_SELECTOR);
    if (!(field instanceof HTMLElement) || field.id === SCAN_CAPTURE_ID) return null;
    return field;
}

/** True while the cashier is in the hidden scan field or another real input. */
function cashierIsTyping(el: Element | null): boolean {
    if (!(el instanceof HTMLElement)) return false;
    if (el.id === SCAN_CAPTURE_ID) return true;
    return formFieldFrom(el) !== null;
}

function PosRegister({ session }: Readonly<{ session: PosSession }>) {
    const t = useTranslations('pos.register');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const cart = usePosCart();
    const [screen, setScreen] = useState<RegisterScreen>('products');
    const [mobileView, setMobileView] = useState<MobileView>('products');
    const [lastOrder, setLastOrder] = useState<PosOrderDetail | null>(null);
    const [saleOrderLoading, setSaleOrderLoading] = useState(false);
    const [afficheurConnected, setAfficheurConnected] = useState(() => isAfficheurConnected());
    const passScanRef = useRef<HTMLInputElement>(null);

    const clientModal = useModal();
    const invoiceModal = useModal();
    const saleOrderModal = useModal();
    const subscriptionModal = useModal();
    const creditPaymentModal = useModal();
    const ordersModal = useModal();
    const presenceModal = useModal();
    const membershipsModal = useModal();
    const closeModal = useModal();

    const { data: products = [], isLoading: productsLoading } = useQuery({
        queryKey: ['pos-products-available'],
        queryFn: fetchAvailablePosProducts,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    });

    const { data: categories = [], isLoading: categoriesLoading } = useQuery({
        queryKey: ['pos-categories'],
        queryFn: fetchPosCategories,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    });

    const { data: sessionOrders } = useQuery({
        queryKey: ['pos-orders', 'session-count', session.id],
        queryFn: () => fetchPosOrders({ sessionId: session.id, page: 1, perPage: 1 }),
    });

    const payableParams = { page: 1, perPage: 1, payable: true as const };
    const { data: payableInvoices } = useQuery({
        queryKey: ['invoices', 'payable', ''],
        queryFn: () => fetchInvoices(payableParams),
        refetchInterval: 30_000,
    });
    const { data: payableSaleOrders } = useQuery({
        queryKey: ['sale-orders', 'payable', ''],
        queryFn: () => fetchSaleOrders(payableParams),
        refetchInterval: 30_000,
    });
    const { data: payableSubscriptions } = useQuery({
        queryKey: ['subscriptions', 'payable', ''],
        queryFn: () => fetchSubscriptions(payableParams),
        refetchInterval: 30_000,
    });

    const onError = (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR });

    const scanInFlightRef = useRef(false);
    const refocusScan = () => {
        requestAnimationFrame(() => passScanRef.current?.focus({ preventScroll: true }));
    };

    const claimPassMutation = useMutation({
        mutationFn: (token: string) => claimPassQr(token),
        onSuccess: (document) => {
            const remaining = round3(document.total - document.amountPaid);
            cart.addDocumentLine({
                subscriptionId: document.id,
                name: document.label,
                amount: remaining,
                client: document.client,
            });
            void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
            void queryClient.invalidateQueries({ queryKey: ['subscriptions', 'payable', ''] });
            setMobileView('order');
            openToast(
                tCommon('success'),
                t('passQrClaimed', {
                    name: personName(document.client),
                    pass: document.label,
                    total: formatMoney(remaining),
                }),
                { type: EToastType.SUCCESS },
            );
            refocusScan();
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('passQrClaimFailed'), { type: EToastType.ERROR });
            refocusScan();
        },
        onSettled: () => {
            scanInFlightRef.current = false;
        },
    });

    const checkInMutation = useMutation({
        mutationFn: (token: string) => checkInMembershipCard(token),
        onSuccess: (result) => {
            const name = personName(result.client);
            let message = t('membershipCheckedIn', { name, pass: result.productName });
            if (result.alreadyCheckedIn) {
                message = t('membershipAlreadyCheckedIn', { name, pass: result.productName });
            } else if (!result.earnsPresence) {
                message = t('membershipAccessOnly', { name, pass: result.productName });
            }
            openToast(tCommon('success'), message, { type: EToastType.SUCCESS });
            refocusScan();
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('membershipCheckInFailed'), {
                type: EToastType.ERROR,
            });
            refocusScan();
        },
        onSettled: () => {
            scanInFlightRef.current = false;
        },
    });

    const scanBusy = claimPassMutation.isPending || checkInMutation.isPending;

    const findProductByCode = (code: string) => {
        if (!code.trim()) return null;
        return products.find((p) => posProductMatchesCode(p, code)) ?? null;
    };

    const handleClassifiedScan = (result: ReturnType<typeof classifyPosScan>) => {
        if (!result || scanInFlightRef.current || scanBusy) return;
        if (passScanRef.current) passScanRef.current.value = '';

        if (result.kind === 'product-code') {
            const match = findProductByCode(result.code);
            if (!match) {
                openToast(tCommon('error'), t('productBarcodeUnknown', { code: result.code }), {
                    type: EToastType.ERROR,
                });
                refocusScan();
                return;
            }
            cart.addProduct(match);
            openToast(
                tCommon('success'),
                t('productBarcodeAdded', { name: match.name }),
                { type: EToastType.SUCCESS },
            );
            refocusScan();
            return;
        }

        scanInFlightRef.current = true;
        if (result.kind === 'pass-claim') {
            claimPassMutation.mutate(result.code);
            return;
        }
        checkInMutation.mutate(result.token);
    };

    const submitCaptureScan = (raw: string) => {
        const classified = classifyPosScan(raw);
        if (!classified) {
            if (raw.trim().length >= 4) {
                openToast(tCommon('error'), t('passQrClaimFailed'), { type: EToastType.ERROR });
            }
            return;
        }
        handleClassifiedScan(classified);
    };

    useHidScanner(
        (result) => {
            handleClassifiedScan(result);
        },
        {
            enabled: screen === 'products',
            onIgnoredScan: (raw) => {
                if (raw.trim().length < 4) return;
                openToast(tCommon('error'), t('passQrClaimFailed'), { type: EToastType.ERROR });
            },
        },
    );

    // Digipos HID wedge needs a focused text field. Any click that is not an input
    // returns focus to the scanner, including empty space and buttons.
    useEffect(() => {
        if (screen !== 'products') return;

        const focusCapture = () => {
            if (scanBusy) return;
            if (cashierIsTyping(document.activeElement)) return;
            passScanRef.current?.focus({ preventScroll: true });
        };

        const onClick = (event: MouseEvent) => {
            if (formFieldFrom(event.target) || (event.target instanceof Element && event.target.closest('label'))) return;
            window.setTimeout(focusCapture, 0);
        };

        focusCapture();
        const onFocusIn = () => {
            window.setTimeout(focusCapture, 0);
        };
        window.addEventListener('focusin', onFocusIn);
        window.addEventListener('click', onClick);
        const intervalId = window.setInterval(focusCapture, 1500);
        return () => {
            window.removeEventListener('focusin', onFocusIn);
            window.removeEventListener('click', onClick);
            window.clearInterval(intervalId);
        };
    }, [screen, scanBusy]);

    useEffect(() => {
        setAfficheurConnectionLostHandler(() => {
            setAfficheurConnected(false);
            openToast(tCommon('error'), t('afficheurLost'), { type: EToastType.ERROR });
        });
        return () => setAfficheurConnectionLostHandler(null);
    }, [openToast, t, tCommon]);

    // After COM2 was authorized once, reopen it on load without the Chrome picker.
    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const ok = await reconnecterAfficheur();
            if (cancelled || !ok) return;
            setAfficheurConnected(true);
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!afficheurConnected) return;
        afficherTotal(cart.total);
    }, [afficheurConnected, cart.total]);

    const handleConnectAfficheur = async () => {
        try {
            await connecterAfficheur();
            setAfficheurConnected(true);
            afficherTotal(cart.total);
        } catch (erreur) {
            if (erreur instanceof DOMException && erreur.name === 'NotFoundError') return;
            if (erreur instanceof Error && erreur.message === 'SERIAL_UNSUPPORTED') {
                openToast(tCommon('error'), t('afficheurUnsupported'), { type: EToastType.ERROR });
                return;
            }
            const detail = erreur instanceof Error && erreur.message ? erreur.message : t('afficheurUnsupported');
            openToast(tCommon('error'), t('afficheurConnectFailed', { message: detail }), {
                type: EToastType.ERROR,
            });
        }
    };

    const orderMutation = useMutation({
        mutationFn: createPosOrder,
        onSuccess: (result) => {
            void queryClient.invalidateQueries({ queryKey: ['pos-products-available'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-product-stats'] });
            void queryClient.invalidateQueries({ queryKey: ['credit-clients'] });
            void queryClient.invalidateQueries({ queryKey: ['credit-client'] });
            void queryClient.invalidateQueries({ queryKey: ['credit-summary'] });
            if ('onCredit' in result) {
                void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
                void queryClient.invalidateQueries({ queryKey: ['subscription'] });
                void queryClient.invalidateQueries({ queryKey: ['invoices'] });
                void queryClient.invalidateQueries({ queryKey: ['invoice'] });
                void queryClient.invalidateQueries({ queryKey: ['sale-orders'] });
                void queryClient.invalidateQueries({ queryKey: ['sale-order'] });
                openToast(
                    t('creditSaleTitle'),
                    t('creditSaleDone', { name: personName(cart.client), total: formatMoney(result.total) }),
                    { type: EToastType.SUCCESS },
                );
                cart.clear();
                startNewOrder();
                return;
            }
            void queryClient.invalidateQueries({ queryKey: ['pos-orders'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-session-summary'] });
            void queryClient.invalidateQueries({ queryKey: ['sale-orders'] });
            void queryClient.invalidateQueries({ queryKey: ['sale-order'] });
            void queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
            void queryClient.invalidateQueries({ queryKey: ['subscription'] });
            void queryClient.invalidateQueries({ queryKey: ['invoices'] });
            void queryClient.invalidateQueries({ queryKey: ['invoice'] });
            cart.clear();
            setLastOrder(result);
            setScreen('receipt');
        },
        onError: (error: Error) => {
            if (!(error instanceof PosSaleError)) return onError(error);
            if (error.reason === 'no-response') {
                openToast(tCommon('error'), t('saleNoResponse'), { type: EToastType.ERROR });
                return;
            }
            // An earlier try of this cart was saved, then the cart changed: validating again
            // after checking is a new sale.
            cart.renewRequestId();
            void queryClient.invalidateQueries({ queryKey: ['pos-orders'] });
            openToast(
                tCommon('error'),
                error.orderNumber === null
                    ? t('saleAlreadyRecordedOnAccount')
                    : t('saleAlreadyRecorded', { number: formatOrderNumber(error.orderNumber) }),
                { type: EToastType.ERROR },
            );
        },
    });

    const closeMutation = useMutation({
        mutationFn: (body: Parameters<typeof closePosSession>[1]) =>
            closePosSession(session.id, body),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['pos-session-current'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-session-last-closed'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-sessions'] });
            void queryClient.invalidateQueries({ queryKey: ['pos-session-summary'] });
            void queryClient.invalidateQueries({ queryKey: ['daily-income'] });
            void queryClient.invalidateQueries({ queryKey: ['daily-income-summary'] });
            void queryClient.invalidateQueries({ queryKey: ['daily-income-trend'] });
            cart.clear();
            closeModal.closeModal();
            router.push(Routes.Pos.index);
        },
        onError,
    });

    const validateOrder = (payments: { method: PosPaymentMethod; amount: number }[]) => {
        orderMutation.mutate({
            requestId: cart.requestId,
            lines: cart.lines.map((line) =>
                line.saleOrderId || line.subscriptionId || line.creditId || line.invoiceId
                    ? {
                          saleOrderId: line.saleOrderId ?? undefined,
                          subscriptionId: line.subscriptionId ?? undefined,
                          creditId: line.creditId ?? undefined,
                          invoiceId: line.invoiceId ?? undefined,
                          saleOrderLineId: line.saleOrderLineId ?? undefined,
                          creditRemainder: line.creditRemainder || undefined,
                          // Document lines are sent as one unit of their total: an order item
                          // shown as "2 × 1,500" is paid as one line of 3,000.
                          quantity: 1,
                          unitPrice: cartLineTotal(line),
                          discountPct: 0,
                      }
                    : {
                          productId: line.productId ?? undefined,
                          quantity: line.quantity,
                          unitPrice: line.unitPrice,
                          discountPct: line.discountPct,
                      },
            ),
            payments,
            creditClientId: cart.client?.id,
            note: cart.note.trim() || undefined,
        });
    };

    const documentLine = ({ document, amount, kind }: { document: PayableDocument; amount: number; kind: DocumentPaymentKind }) => ({
        // Always the product / items name — never a generic "Règlement / Settlement {number}".
        name: kind === 'settle' ? document.label : t('saleOrderDepositLine', { number: document.number }),
        creditRemainder: kind === 'deposit',
        amount,
        client: document.client,
    });

    /**
     * A whole sale order (e.g. a student's snack-bar order) goes into the cart as its products,
     * like a normal sale. Deposits, partly paid orders, or items that don't add up exactly to
     * what is owed keep a single line named after the products.
     */
    const addSaleOrder = async (selection: { document: PayableDocument; amount: number; kind: DocumentPaymentKind }) => {
        const fallback = () => cart.addDocumentLine({ saleOrderId: selection.document.id, ...documentLine(selection) });
        if (selection.kind !== 'settle' || selection.document.amountPaid > 0.0005) {
            fallback();
            return;
        }
        setSaleOrderLoading(true);
        try {
            const order = await fetchSaleOrder(selection.document.id);
            const items = order.lines.map((orderLine) => {
                const quantity = toAmount(orderLine.quantity);
                const lineTotal = toAmount(orderLine.total);
                const unitPrice = quantity > 0 ? round3(lineTotal / quantity) : lineTotal;
                // Show "quantity × unit price" only when it reproduces the line total to the millime.
                const exact = quantity > 0 && round3(unitPrice * quantity) === round3(lineTotal);
                return {
                    saleOrderLineId: orderLine.id,
                    name: exact ? orderLine.productName : `${quantity} × ${orderLine.productName}`,
                    quantity: exact ? quantity : 1,
                    unitPrice: exact ? unitPrice : lineTotal,
                };
            });
            const itemsTotal = round3(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
            if (items.length === 0 || Math.abs(itemsTotal - selection.amount) > 0.0005) {
                fallback();
                return;
            }
            cart.addDocumentLine({ saleOrderId: selection.document.id, ...documentLine(selection), items });
        } catch {
            fallback();
        } finally {
            setSaleOrderLoading(false);
        }
    };

    const startNewOrder = () => {
        setLastOrder(null);
        setScreen('products');
        setMobileView('products');
    };

    const renderBody = () => {
        if (screen === 'receipt' && lastOrder) {
            return <OrganismPosReceiptScreen order={lastOrder} onNewOrder={startNewOrder} />;
        }
        if (screen === 'payment') {
            return (
                <OrganismPosPaymentScreen
                    isSubmitting={orderMutation.isPending}
                    onBack={() => setScreen('products')}
                    onPickClient={() => clientModal.openModal()}
                    onValidate={validateOrder}
                />
            );
        }
        const canPay = cart.lines.length > 0 && cart.lines.every((l) => l.quantity !== 0) && cart.total >= 0;
        return (
            <Div className="flex min-h-0 flex-1 flex-col">
                {/* Visually hidden: Digipos needs a focused text field; feedback is via toasts only. */}
                <input
                    ref={passScanRef}
                    id={SCAN_CAPTURE_ID}
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={scanBusy}
                    aria-label={t('passQrHint')}
                    tabIndex={0}
                    className="sr-only"
                    onBlur={() => {
                        window.setTimeout(() => {
                            if (screen !== 'products') return;
                            if (cashierIsTyping(document.activeElement)) return;
                            passScanRef.current?.focus({ preventScroll: true });
                        }, 0);
                    }}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        event.stopPropagation();
                        const raw = event.currentTarget.value.trim();
                        event.currentTarget.value = '';
                        submitCaptureScan(raw);
                    }}
                />
                <Div className="flex min-h-0 flex-1 flex-col tablet:flex-row">
                <Div
                    className={twMerge(
                        'min-h-0 flex-1 flex-col tablet:flex',
                        mobileView === 'products' ? 'flex' : 'hidden',
                    )}
                >
                    <OrganismPosProductGrid
                        products={products}
                        categories={categories}
                        isLoading={productsLoading || categoriesLoading}
                        onAdd={cart.addProduct}
                    />
                </Div>
                <Div
                    className={twMerge(
                        'min-h-0 flex-1 flex-col border-gray-200 tablet:order-first tablet:flex tablet:w-96 tablet:flex-none tablet:border-e laptop:w-[460px] xl:w-[500px] 2xl:w-[540px]',
                        mobileView === 'order' ? 'flex' : 'hidden',
                    )}
                >
                    <button
                        type="button"
                        onClick={() => setMobileView('products')}
                        className="flex min-h-12 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-4 text-start tablet:hidden"
                    >
                        <Icon
                            name={IconComponentsEnum.arrowLeft}
                            size={ESize.sm}
                            color="text-primary-600"
                            className="rtl:-scale-x-100"
                        />
                        <Label variant={EVariantLabel.bodySmall} color="text-primary-600" className="font-medium">
                            {t('mobileProducts')}
                        </Label>
                    </button>
                    <Div className="flex h-full min-h-0 flex-1 flex-col">
                        <OrganismPosOrderPanel
                            onPay={() => setScreen('payment')}
                            onPickInvoice={() => invoiceModal.openModal()}
                            onPickSaleOrder={() => saleOrderModal.openModal()}
                            onPickSubscription={() => subscriptionModal.openModal()}
                            onPickCreditPayment={() => creditPaymentModal.openModal()}
                            payableCounts={{
                                invoice: payableInvoices?.meta.total ?? 0,
                                saleOrder: payableSaleOrders?.meta.total ?? 0,
                                subscription: payableSubscriptions?.meta.total ?? 0,
                            }}
                        />
                    </Div>
                </Div>
                {mobileView === 'products' ? (
                    <Div className="flex shrink-0 items-center gap-2 border-t border-gray-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] tablet:hidden">
                        <button
                            type="button"
                            onClick={() => setMobileView('order')}
                            className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg bg-gray-100 px-3 text-start"
                        >
                            <Icon name={IconComponentsEnum.shoppingCart} size={ESize.sm} color="text-primary-600" />
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color="text-gray-900"
                                className="truncate font-medium tabular-nums"
                            >
                                {t('mobileOrder', { count: cart.itemsCount, total: formatMoney(cart.total) })}
                            </Label>
                        </button>
                        <Button
                            id="pos-mobile-pay"
                            type={EButtonType.primary}
                            size={EButtonSize.large}
                            text={t('payment')}
                            disabled={!canPay}
                            onClick={() => setScreen('payment')}
                            className="h-12 shrink-0 rounded-lg px-5"
                        />
                    </Div>
                ) : null}
                </Div>
            </Div>
        );
    };

    return (
        <>
            <OrganismPosRegisterBar
                ordersCount={sessionOrders?.meta.total ?? 0}
                onOrders={() => ordersModal.openModal()}
                onPresence={() => presenceModal.openModal()}
                onMemberships={() => membershipsModal.openModal()}
                onCloseSession={() => closeModal.openModal()}
                onConnectAfficheur={() => void handleConnectAfficheur()}
                afficheurConnected={afficheurConnected}
            />
            <Div className="flex min-h-0 flex-1 flex-col">{renderBody()}</Div>
            {scanBusy || saleOrderLoading ? (
                <Div
                    role="status"
                    aria-label={tCommon('loading')}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-white/70"
                >
                    <Spinner size={ESize.lg} color="text-primary-500" />
                </Div>
            ) : null}

            {clientModal.modalPortal(
                <PosClientPickerModal selectedId={cart.client?.id} onSelect={cart.setClient} />,
            )}
            {invoiceModal.modalPortal(
                <PosDocumentPickerModal
                    source="invoice"
                    onSelect={(selection) => cart.addDocumentLine({ invoiceId: selection.document.id, ...documentLine(selection) })}
                />,
            )}
            {saleOrderModal.modalPortal(
                <PosDocumentPickerModal
                    source="saleOrder"
                    onSelect={(selection) => void addSaleOrder(selection)}
                />,
            )}
            {subscriptionModal.modalPortal(
                <PosDocumentPickerModal
                    source="subscription"
                    onSelect={(selection) => cart.addDocumentLine({ subscriptionId: selection.document.id, ...documentLine(selection) })}
                />,
            )}
            {creditPaymentModal.modalPortal(
                <PosCreditPaymentModal
                    onSelect={({ client, credit, amount }) =>
                        cart.addDocumentLine({
                            creditId: credit.id,
                            name: t('creditPaymentLine', { name: credit.label }),
                            amount,
                            client,
                        })
                    }
                />,
            )}
            {ordersModal.modalPortal(<PosSessionOrdersModal sessionId={session.id} />)}
            {presenceModal.modalPortal(<PosPresenceModal />)}
            {membershipsModal.modalPortal(<PosMembershipsModal />)}
            {closeModal.modalPortal(
                <PosCloseSessionModal
                    sessionId={session.id}
                    onSubmit={(values) => closeMutation.mutate(values)}
                    isLoading={closeMutation.isPending}
                />,
            )}
        </>
    );
}

export default function PosRegisterPage() {
    const router = useRouter();
    const { data: session, isLoading, isFetching } = useQuery({
        queryKey: ['pos-session-current'],
        queryFn: fetchCurrentPosSession,
    });

    useEffect(() => {
        // Wait out in-flight refetches (e.g. right after opening a session) before bouncing home.
        if (isLoading || isFetching) return;
        if (!session) router.replace(Routes.Pos.index);
    }, [isLoading, isFetching, session, router]);

    if (!session) {
        return (
            <Div className="flex flex-1 items-center justify-center">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    return (
        <PosCartProvider sessionId={session.id}>
            <PosRegister session={session} />
        </PosCartProvider>
    );
}
