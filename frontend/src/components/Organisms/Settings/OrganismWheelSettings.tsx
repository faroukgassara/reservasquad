'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import UnsavedBar from '@/components/Organisms/Settings/UnsavedBar';
import WheelSpinHistory from '@/components/Organisms/Settings/WheelSpinHistory';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useToast } from '@/contexts/ToastContext';
import {
    EButtonSize,
    EButtonType,
    EInputSize,
    EInputType,
    ESize,
    EToastType,
    EVariantLabel,
} from '@/Enum/Enum';
import { formatMoney } from '@/lib/daily-income-api';
import { round3, toAmount, type PosProduct } from '@/lib/pos-api';
import {
    fetchWheelSettings,
    updateWheelSettings,
    type WheelPrizeKind,
    type WheelSettings,
    type WheelSlice,
} from '@/lib/wheel-api';

/** What one point is worth in the catalog (backend: DINARS_PER_POINT_SPENT). */
const DINARS_PER_POINT = 0.02;
const MAX_SLICES = 12;
const MAX_FREE_SPINS = 20;
const MIN_SPIN_COST = 0.001;
const KINDS: WheelPrizeKind[] = ['nothing', 'points', 'buvette', 'pass'];

/** Same paint as the wheel the students see: winning slices take the colours in turn, "nothing" is dark. */
const PRIZE_COLORS = ['#ffc53d', '#7c4dde', '#ef5a6f', '#12a594', '#4f63d8'];
const NOTHING_COLOR = '#2c3670';
const SLICE_ROW =
    'sm:grid-cols-[0.75rem_minmax(0,1.2fr)_9rem_minmax(0,1.4fr)_6rem_2.25rem]';

const toNumber = (value: string) => {
    const n = Number(value.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
};

const newSlice = (): WheelSlice => ({
    key: `slice-${Date.now().toString(36)}`,
    label: '',
    kind: 'nothing',
    percent: 0,
});

/** Average DT given away by one spin. */
function costPerSpin(slices: WheelSlice[], products: PosProduct[]): number {
    return slices.reduce((sum, slice) => {
        const value =
            slice.kind === 'points'
                ? (slice.points ?? 0) * DINARS_PER_POINT
                : toAmount(products.find((p) => p.id === slice.productId)?.price ?? 0);
        return sum + (slice.kind === 'nothing' ? 0 : (slice.percent / 100) * value);
    }, 0);
}

type DirtyReport = (dirty: boolean) => void;

function Form({
    settings,
    products,
    onDirtyChange,
}: Readonly<{ settings: WheelSettings; products: PosProduct[]; onDirtyChange: DirtyReport }>) {
    const t = useTranslations('settings.wheel');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [draft, setDraft] = useState<WheelSettings>(settings);

    const mutation = useMutation({
        mutationFn: updateWheelSettings,
        onSuccess: (data) => {
            setDraft(data);
            queryClient.setQueryData(['wheel-settings'], data);
            openToast(tCommon('success'), t('saved'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const patch = (index: number, partial: Partial<WheelSlice>) =>
        setDraft((prev) => ({
            ...prev,
            slices: prev.slices.map((slice, i) => (i === index ? { ...slice, ...partial } : slice)),
        }));

    const freeSpinsError = draft.freeSpins > MAX_FREE_SPINS ? t('errors.freeSpinsMax', { max: MAX_FREE_SPINS }) : undefined;
    const spinCostError = draft.spinCost < MIN_SPIN_COST ? t('errors.spinCostMin', { min: MIN_SPIN_COST }) : undefined;
    // A prize that is out of stock is never given: the student gets a "nothing" slice instead.
    const outOfStock = (slice: WheelSlice) => {
        if (slice.kind !== 'buvette') return false;
        const product = products.find((p) => p.id === slice.productId);
        return product?.type === 'STOCKABLE' && toAmount(product.stockQty) < 1;
    };
    const sliceError = (slice: WheelSlice): { field: 'label' | 'percent' | 'points' | 'product'; message: string } | undefined => {
        if (!slice.label.trim()) return { field: 'label', message: t('errors.labelRequired') };
        if (slice.percent > 100) return { field: 'percent', message: t('errors.percentMax') };
        if (slice.kind === 'points' && !((slice.points ?? 0) >= MIN_SPIN_COST)) {
            return { field: 'points', message: t('errors.pointsRequired') };
        }
        if ((slice.kind === 'buvette' || slice.kind === 'pass') && !slice.productId) {
            return { field: 'product', message: t('errors.productRequired') };
        }
        return undefined;
    };

    const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
    useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

    const total = round3(draft.slices.reduce((sum, slice) => sum + slice.percent, 0));
    const firstProblem = (): string | undefined => {
        if (freeSpinsError) return freeSpinsError;
        if (spinCostError) return spinCostError;
        if (draft.slices.length < 2) return t('empty');
        const bad = draft.slices.map(sliceError).find(Boolean);
        if (bad) return bad.message;
        if (total !== 100) return t('total', { total });
        return undefined;
    };
    const save = () => {
        const problem = firstProblem();
        if (problem) {
            openToast(tCommon('error'), problem, { type: EToastType.ERROR });
            return;
        }
        mutation.mutate(draft);
    };
    const cost = costPerSpin(draft.slices, products);
    const price = draft.spinCost * DINARS_PER_POINT;
    const remaining = round3(100 - total);
    const colorOf = (() => {
        let next = 0;
        return draft.slices.map((slice) =>
            slice.kind === 'nothing' || slice.percent <= 0 ? NOTHING_COLOR : PRIZE_COLORS[next++ % PRIZE_COLORS.length],
        );
    })();
    // The leftover goes to a "nothing" slice: the one already there, or a new one.
    const canFillWithNothing = remaining > 0 && (draft.slices.some((slice) => slice.kind === 'nothing') || draft.slices.length < MAX_SLICES);
    const fillWithNothing = () =>
        setDraft((prev) => {
            const index = prev.slices.findIndex((slice) => slice.kind === 'nothing');
            if (index >= 0) {
                return {
                    ...prev,
                    slices: prev.slices.map((slice, i) => (i === index ? { ...slice, percent: round3(slice.percent + remaining) } : slice)),
                };
            }
            return { ...prev, slices: [...prev.slices, { ...newSlice(), label: t('kinds.nothing'), percent: remaining }] };
        });
    const kindOptions = KINDS.map((kind) => ({ value: kind, label: t(`kinds.${kind}`) }));
    const productOptions = (kind: WheelPrizeKind) =>
        products
            .filter((p) => (kind === 'pass') === (p.subscriptionDuration != null))
            .map((p) => ({ value: p.id, label: p.name }));

    return (
        <Div className="flex flex-col gap-4">
            <section className="rounded-2xl border border-gray-200 bg-white">
                <Div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                    <Div className="flex min-w-0 flex-col gap-0.5">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold!">
                            {t('title')}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {t('subtitle')}
                        </Label>
                    </Div>
                    <Toggle
                        id="settings-wheel-enabled"
                        label={t('title')}
                        checked={draft.enabled}
                        onChange={(enabled) => setDraft((prev) => ({ ...prev, enabled }))}
                    />
                </Div>
                <Div className="grid grid-cols-2 items-end gap-3 border-t border-gray-100 px-5 py-4 sm:flex sm:px-6">
                    <Div className="sm:w-72">
                        <Input
                            id="wheel-free-spins"
                            size={EInputSize.small}
                            type={EInputType.number}
                            label={t('freeSpins')}
                            value={String(draft.freeSpins)}
                            error={Boolean(freeSpinsError)}
                            hintText={freeSpinsError}
                            onChange={(e) =>
                                setDraft((prev) => ({ ...prev, freeSpins: Math.max(0, Math.floor(toNumber(e.target.value))) }))
                            }
                        />
                    </Div>
                    <Div className="sm:w-72">
                        <Input
                            id="wheel-spin-cost"
                            size={EInputSize.small}
                            type={EInputType.number}
                            label={t('spinCost')}
                            value={String(draft.spinCost)}
                            error={Boolean(spinCostError)}
                            hintText={spinCostError}
                            onChange={(e) => setDraft((prev) => ({ ...prev, spinCost: toNumber(e.target.value) }))}
                        />
                    </Div>
                </Div>
            </section>

            {/* No overflow-hidden: the product dropdown's list would be clipped. */}
            <section className="rounded-2xl border border-gray-200 bg-white">
                <Div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold!">
                        {t('slices')}
                    </Label>
                    <Button
                        id="wheel-add-slice"
                        type={EButtonType.secondary}
                        size={EButtonSize.small}
                        text={t('addSlice')}
                        disabled={draft.slices.length >= MAX_SLICES}
                        onClick={() => setDraft((prev) => ({ ...prev, slices: [...prev.slices, newSlice()] }))}
                    />
                </Div>

                {/* The odds at a glance: one bar split by slice, and what is left to share out. */}
                <Div className="flex flex-col gap-2 border-t border-gray-100 px-5 py-4 sm:px-6">
                    <div
                        role="img"
                        aria-label={t('total', { total })}
                        className="flex h-3 w-full overflow-hidden rounded-full bg-gray-100"
                    >
                        {draft.slices.map((slice, index) =>
                            slice.percent > 0 ? (
                                <span
                                    key={slice.key}
                                    className="h-full border-e border-white last:border-e-0"
                                    style={{
                                        width: `${(slice.percent / Math.max(total, 100)) * 100}%`,
                                        backgroundColor: colorOf[index],
                                    }}
                                />
                            ) : null,
                        )}
                    </div>
                    <Div className="flex flex-wrap items-center justify-between gap-2">
                        <Label
                            variant={EVariantLabel.caption}
                            color={total === 100 ? 'text-success-700' : 'text-danger-600'}
                            className="font-medium tabular-nums"
                        >
                            {total === 100
                                ? t('totalOk')
                                : remaining > 0
                                  ? t('totalRemaining', { total, remaining })
                                  : t('totalOver', { total, over: round3(-remaining) })}
                        </Label>
                        {canFillWithNothing ? (
                            <Button
                                id="wheel-fill-nothing"
                                type={EButtonType.secondary}
                                size={EButtonSize.small}
                                text={t('fillNothing', { remaining })}
                                onClick={fillWithNothing}
                            />
                        ) : null}
                    </Div>
                </Div>

                {draft.slices.length === 0 ? (
                    <Div className="border-t border-gray-100 px-5 py-6 sm:px-6">
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {t('empty')}
                        </Label>
                    </Div>
                ) : (
                    <Div className="border-t border-gray-100">
                        <Div className={`hidden items-center gap-3 px-5 pt-3 sm:grid sm:px-6 ${SLICE_ROW}`}>
                            <span />
                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                {t('label')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                {t('kind')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                {t('prize')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                {t('percent')}
                            </Label>
                            <span />
                        </Div>
                        <Div className="divide-y divide-gray-100">
                            {draft.slices.map((slice, index) => {
                                const problem = sliceError(slice);
                                const warning = outOfStock(slice) ? t('errors.outOfStock') : undefined;
                                return (
                                    <Div key={slice.key} className="px-5 py-2.5 sm:px-6">
                                        <Div
                                            className={`grid grid-cols-[0.75rem_minmax(0,1fr)_5.5rem_2.25rem] items-center gap-x-3 gap-y-2 ${SLICE_ROW}`}
                                        >
                                            <span
                                                aria-hidden
                                                className="size-3 rounded-full"
                                                style={{ backgroundColor: colorOf[index] }}
                                            />
                                            <Input
                                                id={`wheel-label-${index}`}
                                                size={EInputSize.small}
                                                placeholder={t('label')}
                                                value={slice.label}
                                                error={problem?.field === 'label'}
                                                onChange={(e) => patch(index, { label: e.target.value })}
                                            />
                                            <Div className="order-last col-span-2 col-start-2 sm:order-none sm:col-span-1 sm:col-start-auto">
                                                <Dropdown
                                                    size={EInputSize.small}
                                                    options={kindOptions}
                                                    value={slice.kind}
                                                    onChange={(value) =>
                                                        patch(index, {
                                                            kind: value as WheelPrizeKind,
                                                            points: undefined,
                                                            productId: undefined,
                                                        })
                                                    }
                                                />
                                            </Div>
                                            <Div className="order-last col-span-3 col-start-2 sm:order-none sm:col-span-1 sm:col-start-auto">
                                                {slice.kind === 'points' ? (
                                                    <Input
                                                        id={`wheel-points-${index}`}
                                                        size={EInputSize.small}
                                                        type={EInputType.number}
                                                        placeholder={t('points')}
                                                        suffix={<span className="text-xs text-gray-500">{t('pointsUnit')}</span>}
                                                        value={String(slice.points ?? '')}
                                                        error={problem?.field === 'points'}
                                                        onChange={(e) => patch(index, { points: toNumber(e.target.value) })}
                                                    />
                                                ) : null}
                                                {slice.kind === 'buvette' || slice.kind === 'pass' ? (
                                                    <Dropdown
                                                        size={EInputSize.small}
                                                        options={productOptions(slice.kind)}
                                                        value={slice.productId}
                                                        onChange={(value) => patch(index, { productId: String(value) })}
                                                        searchable
                                                        placeholder={t('product')}
                                                    />
                                                ) : null}
                                                {slice.kind === 'nothing' ? (
                                                    <Label variant={EVariantLabel.caption} color="text-gray-400">
                                                        —
                                                    </Label>
                                                ) : null}
                                            </Div>
                                            <Input
                                                id={`wheel-percent-${index}`}
                                                size={EInputSize.small}
                                                type={EInputType.number}
                                                placeholder={t('percent')}
                                                suffix={<span className="text-xs text-gray-500">%</span>}
                                                value={String(slice.percent)}
                                                error={problem?.field === 'percent'}
                                                onChange={(e) => patch(index, { percent: toNumber(e.target.value) })}
                                            />
                                            <IconButton
                                                id={`wheel-remove-${index}`}
                                                icon="trash"
                                                label={t('remove')}
                                                color="text-gray-500"
                                                onClick={() =>
                                                    setDraft((prev) => ({
                                                        ...prev,
                                                        slices: prev.slices.filter((_, i) => i !== index),
                                                    }))
                                                }
                                            />
                                        </Div>
                                        {problem || warning ? (
                                            <Label
                                                variant={EVariantLabel.caption}
                                                color={problem ? 'text-danger-600' : 'text-warning-700'}
                                                className="mt-1 block ps-6"
                                            >
                                                {problem?.message ?? warning}
                                            </Label>
                                        ) : null}
                                    </Div>
                                );
                            })}
                        </Div>
                    </Div>
                )}
                <Div
                    className={`flex flex-col gap-0.5 rounded-b-2xl border-t border-gray-100 px-5 py-3 sm:px-6 ${
                        cost > price ? 'bg-warning-50' : 'bg-gray-50'
                    }`}
                >
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                        {t('averageCost', { cost: formatMoney(cost) })}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-600">
                        {t('priceWorth', { price: formatMoney(price) })}
                    </Label>
                </Div>
            </section>

            <UnsavedBar
                visible={dirty}
                isSaving={mutation.isPending}
                onDiscard={() => setDraft(settings)}
                onSave={save}
            />
        </Div>
    );
}

export default function OrganismWheelSettings({
    products,
    onDirtyChange,
}: Readonly<{ products: PosProduct[]; onDirtyChange: DirtyReport }>) {
    const tCommon = useTranslations('common');
    const { data, error, isLoading } = useQuery({ queryKey: ['wheel-settings'], queryFn: fetchWheelSettings });

    if (isLoading) {
        return (
            <Div className="flex justify-center py-16">
                <Spinner color="text-primary-500" size={ESize.lg} />
            </Div>
        );
    }
    if (!data) {
        return (
            <Label variant={EVariantLabel.bodySmall} color="text-danger-600">
                {error instanceof Error ? error.message : tCommon('error')}
            </Label>
        );
    }
    return (
        <Div className="flex flex-col gap-8">
            <Form settings={data} products={products} onDirtyChange={onDirtyChange} />
            <WheelSpinHistory />
        </Div>
    );
}
