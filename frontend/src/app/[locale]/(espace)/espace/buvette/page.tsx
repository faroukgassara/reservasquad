'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { getMediaUrl } from '@/lib/media-url';
import { formatMoney } from '@/lib/money';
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

type CartLine = {
    productId: string;
    name: string;
    unitPrice: number;
    quantity: number;
};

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
    const [cart, setCart] = useState<CartLine[]>([]);
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);

    const buvetteQuery = useQuery({
        queryKey: ['student-buvette'],
        queryFn: fetchStudentBuvette,
    });

    const submitMutation = useMutation({
        mutationFn: () =>
            createStudentBuvetteOrder(
                cart.map((line) => ({ productId: line.productId, quantity: line.quantity })),
            ),
        onSuccess: async () => {
            openToast(tCommon('success'), t('submitSuccess'), { type: EToastType.SUCCESS });
            setCart([]);
            await queryClient.invalidateQueries({ queryKey: ['student-buvette'] });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('submitFailed'), { type: EToastType.ERROR });
        },
    });

    const cartTotal = useMemo(
        () => cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
        [cart],
    );
    const cartCount = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);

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

    if (buvetteQuery.isLoading) {
        return (
            <Div className="flex flex-1 items-center justify-center py-16">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    if (buvetteQuery.error || !buvetteQuery.data) {
        return (
            <Div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
                <Label variant={EVariantLabel.body} color="text-gray-700">
                    {tEspace('loadError')}
                </Label>
                <Button
                    id="espace-buvette-retry"
                    type={EButtonType.primary}
                    text={tEspace('retry')}
                    isLoading={buvetteQuery.isFetching}
                    onClick={() => void buvetteQuery.refetch()}
                />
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
        const inCart = cart.find((line) => line.productId === product.id);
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
                    <Div className="flex shrink-0 items-center gap-1.5 pe-1">
                        <button
                            type="button"
                            aria-label={t('decreaseQty')}
                            className="flex size-8 items-center justify-center rounded-full bg-gray-100 text-sm font-bold text-gray-700 transition-colors hover:bg-gray-200"
                            onClick={() => setQuantity(product.id, inCart.quantity - 1)}
                        >
                            −
                        </button>
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color="text-gray-900"
                            className="min-w-5 text-center tabular-nums font-semibold"
                        >
                            {String(inCart.quantity)}
                        </Label>
                        <button
                            type="button"
                            aria-label={t('increaseQty')}
                            className="flex size-8 items-center justify-center rounded-full bg-primary-500 text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-40"
                            disabled={inCart.quantity >= MAX_QTY_PER_ITEM}
                            onClick={() => setQuantity(product.id, inCart.quantity + 1)}
                        >
                            <Icon name={IconComponentsEnum.plus} size={ESize.sm} color="text-white" />
                        </button>
                    </Div>
                ) : (
                    <button
                        id={`espace-buvette-add-${product.id}`}
                        type="button"
                        onClick={() => addProduct(product)}
                        className={twMerge(
                            'me-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-2xs transition-transform hover:scale-105',
                            tone.solid,
                        )}
                        aria-label={t('add')}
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
                    <Label variant={EVariantLabel.h5} color="text-gray-900" className="truncate">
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
        <Div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-28">
            <Div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-800 via-primary-700 to-primary-500 px-6 py-6 shadow-lg sm:px-8 sm:py-8">
                <Div
                    aria-hidden
                    className="absolute -end-12 -top-16 size-48 rounded-full bg-accent-500/30 blur-2xl"
                />
                <Div
                    aria-hidden
                    className="absolute -bottom-20 end-1/3 size-40 rounded-full bg-white/10 blur-2xl"
                />
                <Div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <Div className="flex flex-col gap-1">
                        <Label variant={EVariantLabel.h3} color="text-white">
                            {t('title')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-white" className="opacity-80">
                            {t('subtitle')}
                        </Label>
                    </Div>
                    {hasCatalog ? (
                        <span className="inline-flex w-fit items-center rounded-full bg-white/15 px-3.5 py-1.5 ring-1 ring-white/25">
                            <Label variant={EVariantLabel.caption} color="text-white" className="font-medium">
                                {t('summary', {
                                    categories: categories.length,
                                    products: totalProducts,
                                })}
                            </Label>
                        </span>
                    ) : null}
                </Div>
            </Div>

            {hasCatalog ? (
                <Input
                    id="espace-buvette-search"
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
                        <Label variant={EVariantLabel.h5} color="text-gray-900" className="truncate">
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
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-warning-700"
                                        className="mt-2 block tabular-nums"
                                    >
                                        {t('pendingPayHint', { value: formatMoney(remaining) })}
                                    </Label>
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

            <Div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-gray-100 bg-white/95 px-4 py-3 backdrop-blur-md laptop:bottom-0">
                <Div className="mx-auto flex w-full max-w-4xl items-center gap-3">
                    <Div className="min-w-0 flex-1">
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                            {t('cartTitle')}
                            {cartCount > 0 ? ` · ${cartCount}` : ''}
                        </Label>
                        <Label
                            variant={EVariantLabel.h5}
                            color="text-gray-900"
                            className="block tabular-nums"
                        >
                            {cart.length ? formatMoney(cartTotal) : t('cartEmpty')}
                        </Label>
                    </Div>
                    <Button
                        id="espace-buvette-submit"
                        type={EButtonType.primary}
                        text={t('submit')}
                        disabled={!cart.length}
                        isLoading={submitMutation.isPending}
                        className="shrink-0 rounded-xl"
                        onClick={() => submitMutation.mutate()}
                    />
                </Div>
            </Div>
        </Div>
    );
}
