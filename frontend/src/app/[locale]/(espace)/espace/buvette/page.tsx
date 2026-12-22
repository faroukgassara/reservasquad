'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import EspaceCartSheet, { CartStepper, type CartLine } from '@/components/Organisms/Espace/EspaceCartSheet';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { BUVETTE_CART_KEY } from '@/lib/espace-device';
import { getMediaUrl } from '@/lib/media-url';
import { formatMoney } from '@/lib/format';
import { formatSaleNumber } from '@/lib/pos-api';
import {
    createStudentBuvetteOrder,
    fetchStudentBuvette,
    type StudentBuvetteCategory,
    type StudentBuvetteProduct,
} from '@/lib/student-api';
import type { ELabelColor } from '@/theme/labelColors';

/** Mirrors the backend's per-item limit for student orders (STUDENT_MAX_QTY_PER_LINE). */
const MAX_QTY_PER_ITEM = 20;

/** The cart left on this device, ignoring anything that no longer reads as one. */
function readStoredCart(): CartLine[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(BUVETTE_CART_KEY) ?? '[]');
        if (!Array.isArray(stored)) return [];
        return (stored as CartLine[]).filter(
            (line) => typeof line?.productId === 'string' && Number.isInteger(line.quantity) && line.quantity > 0,
        );
    } catch {
        return [];
    }
}

interface ITone {
    solid: string;
    soft: string;
    ring: string;
    text: ELabelColor;
    dot: string;
}

const TONES: ITone[] = [
    {
        solid: 'bg-gradient-to-br from-primary-600 to-primary-400',
        soft: 'bg-primary-50',
        ring: 'ring-primary-400',
        text: 'text-primary-700',
        dot: 'bg-primary-500',
    },
    {
        solid: 'bg-gradient-to-br from-accent-600 to-accent-400',
        soft: 'bg-accent-50',
        ring: 'ring-accent-400',
        text: 'text-accent-700',
        dot: 'bg-accent-500',
    },
    {
        solid: 'bg-gradient-to-br from-success-600 to-success-400',
        soft: 'bg-success-50',
        ring: 'ring-success-400',
        text: 'text-success-700',
        dot: 'bg-success-500',
    },
    {
        solid: 'bg-gradient-to-br from-warning-600 to-warning-400',
        soft: 'bg-warning-50',
        ring: 'ring-warning-400',
        text: 'text-warning-700',
        dot: 'bg-warning-500',
    },
];

const normalize = (value: string) =>
    value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

function Thumbnail({
    imageUrl,
    name,
    tone,
    className,
}: Readonly<{ imageUrl: string | null; name: string; tone: ITone; className?: string }>) {
    const src = imageUrl ? getMediaUrl(imageUrl) : '';
    return (
        <div
            className={twMerge(
                'relative flex shrink-0 items-center justify-center overflow-hidden',
                src ? 'bg-gray-50' : tone.solid,
                className,
            )}
        >
            {src ? (
                <Image
                    src={src}
                    alt={name}
                    fill
                    sizes="64px"
                    unoptimized={src.startsWith('data:') || src.startsWith('blob:')}
                    className="object-cover"
                />
            ) : (
                <span aria-hidden className="select-none text-lg font-bold uppercase text-white">
                    {name.trim().charAt(0)}
                </span>
            )}
        </div>
    );
}

export default function EspaceBuvettePage() {
    const t = useTranslations('espace.buvette');
    const tCommon = useTranslations('common');
    const tEspace = useTranslations('espace');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [cart, setCart] = useState<CartLine[]>(readStoredCart);
    const [isReviewing, setReviewing] = useState(false);
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);

    const buvetteQuery = useQuery({
        queryKey: ['student-buvette'],
        queryFn: fetchStudentBuvette,
        // The snack bar says when an order is ready, and the till takes the payment: follow both from here.
        refetchInterval: (query) => (query.state.data?.pendingOrders.length ? 20_000 : false),
    });

    useEffect(() => {
        try {
            if (cart.length) localStorage.setItem(BUVETTE_CART_KEY, JSON.stringify(cart));
            else localStorage.removeItem(BUVETTE_CART_KEY);
        } catch {
            // The cart then only lasts as long as the page.
        }
    }, [cart]);

    // A remembered line follows today's catalogue: new price, or gone if no longer sold.
    const lines = useMemo(() => {
        const products = new Map(
            (buvetteQuery.data?.categories ?? []).flatMap((section) =>
                section.products.map((product) => [product.id, product] as const),
            ),
        );
        return cart.flatMap((line) => {
            const product = products.get(line.productId);
            if (!product) return [];
            return [{ ...line, name: product.name, unitPrice: product.price, quantity: Math.min(MAX_QTY_PER_ITEM, line.quantity) }];
        });
    }, [cart, buvetteQuery.data?.categories]);

    const submitMutation = useMutation({
        mutationFn: () =>
            createStudentBuvetteOrder(
                lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
            ),
        onSuccess: async () => {
            openToast(tCommon('success'), t('submitSuccess'), { type: EToastType.SUCCESS });
            setCart([]);
            setReviewing(false);
            await queryClient.invalidateQueries({ queryKey: ['student-buvette'] });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('submitFailed'), { type: EToastType.ERROR });
        },
    });

    const cartTotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    const cartCount = lines.reduce((sum, line) => sum + line.quantity, 0);

    const categories = useMemo(
        () =>
            (buvetteQuery.data?.categories ?? []).map((section) => ({
                ...section,
                name: section.name ?? t('otherCategory'),
            })),
        [buvetteQuery.data?.categories, t],
    );
    const pendingOrders = buvetteQuery.data?.pendingOrders ?? [];

    const toneFor = useMemo(() => {
        const map = new Map(categories.map((section, index) => [section.id, TONES[index % TONES.length]]));
        return (id: string) => map.get(id) ?? TONES[0];
    }, [categories]);

    const searching = normalize(query).length > 0;
    const visibleSections = useMemo(() => {
        if (searching) {
            const needle = normalize(query);
            return categories
                .map((section) => ({
                    ...section,
                    products: section.products.filter((product) =>
                        normalize(product.name).includes(needle),
                    ),
                }))
                .filter((section) => section.products.length > 0);
        }
        return selectedId ? categories.filter((section) => section.id === selectedId) : categories;
    }, [categories, query, searching, selectedId]);

    const totalProducts = categories.reduce((sum, section) => sum + section.products.length, 0);
    const resultCount = visibleSections.reduce((sum, section) => sum + section.products.length, 0);
    const hasCatalog = categories.length > 0;

    const addProduct = (product: StudentBuvetteProduct) => {
        // The sheet may have closed itself when the cart emptied: don't let it pop back up.
        setReviewing(false);
        setCart((prev) => {
            const existing = prev.find((line) => line.productId === product.id);
            if (existing) {
                return prev.map((line) =>
                    line.productId === product.id
                        ? { ...line, quantity: Math.min(MAX_QTY_PER_ITEM, line.quantity + 1) }
                        : line,
                );
            }
            return [
                ...prev,
                {
                    productId: product.id,
                    name: product.name,
                    unitPrice: product.price,
                    quantity: 1,
                },
            ];
        });
    };

    const setQuantity = (productId: string, quantity: number) => {
        setCart((prev) => {
            if (quantity <= 0) return prev.filter((line) => line.productId !== productId);
            const capped = Math.min(MAX_QTY_PER_ITEM, quantity);
            return prev.map((line) => (line.productId === productId ? { ...line, quantity: capped } : line));
        });
    };

    if (!buvetteQuery.data) {
        return (
            <Div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6">
                <EspacePageHeader title={t('title')} />
                {buvetteQuery.isLoading ? (
                    <Div className="flex justify-center py-16">
                        <Spinner size={ESize.lg} color="text-primary-500" />
                    </Div>
                ) : (
                    <ErrorState message={tEspace('loadError')} onRetry={() => void buvetteQuery.refetch()} />
                )}
            </Div>
        );
    }

    const renderEmptyState = (message: string, icon?: IconComponentsEnum) => (
        <Div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center">
            {icon ? <Icon name={icon} size={ESize.md} color="text-gray-400" /> : null}
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                {message}
            </Label>
        </Div>
    );

    const renderProductCard = (product: StudentBuvetteProduct, tone: ITone) => {
        const inCart = lines.find((line) => line.productId === product.id);
        return (
            <li
                key={product.id}
                className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-2.5 shadow-2xs transition-shadow hover:shadow-md"
            >
                <Thumbnail
                    imageUrl={product.imageUrl}
                    name={product.name}
                    tone={tone}
                    className="size-14 rounded-xl"
                />
                <Div className="min-w-0 flex-1">
                    <Label
                        variant={EVariantLabel.bodySmall}
                        color="text-gray-900"
                        className="block line-clamp-2 font-semibold"
                    >
                        {product.name}
                    </Label>
                    <Label
                        variant={EVariantLabel.body}
                        color={tone.text}
                        className="mt-0.5 block tabular-nums font-bold!"
                    >
                        {formatMoney(product.price)}
                    </Label>
                </Div>
                {inCart ? (
                    <CartStepper
                        name={product.name}
                        quantity={inCart.quantity}
                        max={MAX_QTY_PER_ITEM}
                        onChange={(quantity) => setQuantity(product.id, quantity)}
                    />
                ) : (
                    <button
                        id={`espace-buvette-add-${product.id}`}
                        type="button"
                        onClick={() => addProduct(product)}
                        className={twMerge(
                            'me-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-2xs transition-transform hover:scale-105',
                            tone.solid,
                        )}
                        aria-label={t('addOf', { name: product.name })}
                    >
                        <Icon name={IconComponentsEnum.plus} size={ESize.sm} color="text-white" />
                    </button>
                )}
            </li>
        );
    };

    const renderSection = (section: StudentBuvetteCategory & { name: string }) => {
        const tone = toneFor(section.id);
        return (
            <section key={section.id} className="space-y-3">
                <Div className="flex items-center gap-2.5">
                    <span className={twMerge('h-6 w-1.5 rounded-full', tone.dot)} />
                    <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="truncate">
                        {section.name}
                    </Label>
                    <span
                        className={twMerge(
                            'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2',
                            tone.solid,
                        )}
                    >
                        <Label
                            variant={EVariantLabel.caption}
                            color="text-white"
                            className="block leading-none! font-semibold"
                        >
                            {String(section.products.length)}
                        </Label>
                    </span>
                </Div>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {section.products.map((product) => renderProductCard(product, tone))}
                </ul>
            </section>
        );
    };

    return (
        <Div className={twMerge('mx-auto flex w-full max-w-4xl flex-col gap-6', lines.length > 0 && 'pb-24')}>
            <EspacePageHeader title={t('title')} subtitle={t('subtitle')} />
            {hasCatalog ? (
                <Label variant={EVariantLabel.caption} color="text-gray-500" className="-mt-3 block">
                    {t('summary', { categories: categories.length, products: totalProducts })}
                </Label>
            ) : null}

            {hasCatalog ? (
                <Input
                    id="espace-buvette-search"
                    aria-label={t('searchPlaceholder')}
                    leftIcon="search"
                    placeholder={t('searchPlaceholder')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
            ) : null}

            {pendingOrders.length > 0 ? (
                <section aria-label={t('pendingTitle')} className="space-y-3">
                    <Div className="flex items-center gap-2.5">
                        <span className="h-6 w-1.5 rounded-full bg-warning-500" />
                        <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900" className="truncate">
                            {t('pendingTitle')}
                        </Label>
                        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-gradient-to-br from-warning-600 to-warning-400 px-2">
                            <Label
                                variant={EVariantLabel.caption}
                                color="text-white"
                                className="block leading-none! font-semibold"
                            >
                                {String(pendingOrders.length)}
                            </Label>
                        </span>
                    </Div>
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="block">
                        {t('pendingBody')}
                    </Label>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {pendingOrders.map((order) => {
                            const remaining = Math.max(0, order.total - order.amountPaid);
                            return (
                                <li
                                    key={order.id}
                                    className="rounded-2xl border border-gray-100 bg-white p-4 shadow-2xs"
                                >
                                    <Div className="flex items-start justify-between gap-3">
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-900"
                                            className="font-semibold"
                                        >
                                            {t('orderNumber', { number: formatSaleNumber(order.number) })}
                                        </Label>
                                        <Label
                                            variant={EVariantLabel.body}
                                            color="text-primary-700"
                                            className="tabular-nums font-bold!"
                                        >
                                            {formatMoney(order.total)}
                                        </Label>
                                    </Div>
                                    <ul className="mt-2 space-y-1">
                                        {order.lines.map((line) => (
                                            <li key={`${order.id}-${line.productName}`}>
                                                <Label variant={EVariantLabel.caption} color="text-gray-500">
                                                    {t('qtyLine', {
                                                        qty: line.quantity,
                                                        name: line.productName,
                                                    })}
                                                </Label>
                                            </li>
                                        ))}
                                    </ul>
                                    <Div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                        <span
                                            className={twMerge(
                                                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
                                                order.readyAt
                                                    ? 'bg-success-50 text-success-700'
                                                    : 'bg-gray-100 text-gray-600',
                                            )}
                                        >
                                            {order.readyAt ? (
                                                <Icon
                                                    name={IconComponentsEnum.checkCircle}
                                                    size={ESize.xs}
                                                    color="text-success-700"
                                                />
                                            ) : null}
                                            {order.readyAt ? t('ready') : t('preparing')}
                                        </span>
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color="text-warning-700"
                                            className="tabular-nums"
                                        >
                                            {t('pendingPayHint', { value: formatMoney(remaining) })}
                                        </Label>
                                    </Div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ) : null}

            {hasCatalog && !searching ? (
                <Div className="grid grid-cols-2 gap-3 tablet:grid-cols-4">
                    {categories.map((section) => {
                        const tone = toneFor(section.id);
                        const selected = selectedId === section.id;
                        return (
                            <button
                                key={section.id}
                                id={`espace-buvette-category-${section.id}`}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => setSelectedId(selected ? null : section.id)}
                                className={twMerge(
                                    'flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border border-gray-100 bg-white p-3 text-start shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-md',
                                    selected && ['ring-2', tone.ring, tone.soft],
                                )}
                            >
                                <Thumbnail
                                    imageUrl={section.imageUrl}
                                    name={section.name}
                                    tone={tone}
                                    className="size-11 rounded-xl"
                                />
                                <span className="flex min-w-0 flex-col">
                                    <Label
                                        variant={EVariantLabel.bodySmall}
                                        color="text-gray-900"
                                        className="cursor-pointer truncate font-semibold"
                                    >
                                        {section.name}
                                    </Label>
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-gray-500"
                                        className="cursor-pointer"
                                    >
                                        {t('productCount', { count: section.products.length })}
                                    </Label>
                                </span>
                            </button>
                        );
                    })}
                </Div>
            ) : null}

            {selectedId && !searching ? (
                <button
                    id="espace-buvette-show-all"
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 transition-colors hover:bg-gray-50"
                >
                    <Icon name={IconComponentsEnum.close} size={ESize.xs} color="text-gray-500" />
                    <Label
                        variant={EVariantLabel.caption}
                        color="text-gray-700"
                        className="cursor-pointer font-medium"
                    >
                        {t('showAll')}
                    </Label>
                </button>
            ) : null}

            {!hasCatalog
                ? renderEmptyState(t('empty'), IconComponentsEnum.shoppingCart)
                : null}

            {hasCatalog && searching && visibleSections.length === 0
                ? renderEmptyState(t('noResults', { query: query.trim() }), IconComponentsEnum.search)
                : null}

            {hasCatalog && visibleSections.length > 0 ? (
                <Div className="space-y-8">
                    {searching ? (
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="block">
                            {t('resultsCount', { count: resultCount })}
                        </Label>
                    ) : null}
                    {visibleSections.map((section) => renderSection(section))}
                </Div>
            ) : null}

            <Label variant={EVariantLabel.caption} color="text-gray-400" className="block text-center">
                {t('footer')}
            </Label>

            <AnimatePresence>
                {lines.length > 0 ? (
                    <motion.div
                        key="cart-bar"
                        initial={{ y: 24, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 24, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-gray-100 bg-white/95 px-4 py-2 backdrop-blur-md laptop:bottom-0 laptop:start-56 xl:start-60"
                    >
                        <Div className="mx-auto flex w-full max-w-4xl items-center gap-3">
                            <button
                                id="espace-buvette-cart"
                                type="button"
                                aria-haspopup="dialog"
                                onClick={() => setReviewing(true)}
                                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-start"
                            >
                                <span className="min-w-0">
                                    <span className="block text-xs text-gray-500">{`${t('cartTitle')} · ${cartCount}`}</span>
                                    <span className="block text-lg font-semibold tabular-nums text-gray-900">
                                        {formatMoney(cartTotal)}
                                    </span>
                                </span>
                                <Icon name={IconComponentsEnum.chevronDown} size={ESize.sm} color="text-gray-500" className="rotate-180" />
                            </button>
                            <Button
                                id="espace-buvette-review"
                                type={EButtonType.primary}
                                text={t('review')}
                                className="shrink-0 rounded-xl"
                                onClick={() => setReviewing(true)}
                            />
                        </Div>
                    </motion.div>
                ) : null}
            </AnimatePresence>

            {isReviewing && lines.length > 0 ? (
                <EspaceCartSheet
                    lines={lines}
                    total={cartTotal}
                    maxQuantity={MAX_QTY_PER_ITEM}
                    isSending={submitMutation.isPending}
                    onQuantity={setQuantity}
                    onClose={() => setReviewing(false)}
                    onConfirm={() => submitMutation.mutate()}
                />
            ) : null}
        </Div>
    );
}
