'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm, useStore } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useRouter } from '@/i18n/navigation';
import {
    fetchDailyIncomeSettings,
    updateDailyIncomeSettings,
    type DailyIncomeSettings,
} from '@/lib/daily-income-api';
import {
    fetchAvailablePosProducts,
    fetchPosSettings,
    fetchPresenceRewardSettings,
    updatePosSettings,
    updatePresenceRewardSettings,
    type PosProduct,
    type PosSettings,
    type PresenceRewardSettings,
    type PresenceRewardTierInput,
} from '@/lib/pos-api';
import { Routes } from '@/lib/routes';
import OrganismWheelSettings from '@/components/Organisms/Settings/OrganismWheelSettings';
import OrganismOpeningCalendarSettings from '@/components/Organisms/Settings/OrganismOpeningCalendarSettings';
import SettingsFrame, { useSettingsSection } from '@/components/Organisms/Settings/SettingsFrame';
import UnsavedBar from '@/components/Organisms/Settings/UnsavedBar';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import {
    EButtonSize,
    EButtonType,
    EInputSize,
    EInputType,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum,
} from '@/Enum/Enum';

type PresenceTierTrack = 'stampTiers' | 'monthlyTiers' | 'streakTiers';

const emptyPresenceTier = (prefix: string): PresenceRewardTierInput => ({
    key: `${prefix}-${Date.now().toString(36)}`,
    threshold: 5,
    rewardKind: 'buvette',
    productId: '',
    label: '',
});

const BUCKETS = [
    { key: 'chargesPercentage', label: 'charges', swatch: 'bg-primary-200', accent: 'accent-primary-300' },
    { key: 'savingsPercentage', label: 'savings', swatch: 'bg-success-500', accent: 'accent-success-500' },
    { key: 'benefitsPercentage', label: 'benefits', swatch: 'bg-accent-500', accent: 'accent-accent-500' },
    {
        key: 'savingsForChargesPercentage',
        label: 'savingsForCharges',
        swatch: 'bg-gray-400',
        accent: 'accent-gray-500',
    },
] as const;

type BucketKey = (typeof BUCKETS)[number]['key'];

const toPercent = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

function PanelHeader({
    icon,
    title,
    subtitle,
}: Readonly<{ icon: IconComponentsEnum; title: string; subtitle: string }>) {
    return (
        <Div className="flex items-start gap-3 border-b border-gray-100 px-5 py-4 sm:px-6">
            <Div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-500">
                <Icon name={icon} size={ESize.sm} color="text-white" />
            </Div>
            <Div className="flex min-w-0 flex-col gap-0.5">
                <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="font-bold!">
                    {title}
                </Label>
                <Label variant={EVariantLabel.caption} color="text-gray-500">
                    {subtitle}
                </Label>
            </Div>
        </Div>
    );
}

type DirtyReport = (dirty: boolean) => void;

function DailyIncomeSettingsForm({
    settings,
    onDirtyChange,
}: Readonly<{ settings: DailyIncomeSettings; onDirtyChange: DirtyReport }>) {
    const t = useTranslations('settings');
    const tCommon = useTranslations('common');
    const queryClient = useQueryClient();
    const { openToast } = useToast();

    const initialValues: Record<BucketKey, string> = {
        chargesPercentage: String(settings.chargesPercentage ?? 50),
        savingsPercentage: String(settings.savingsPercentage ?? 20),
        benefitsPercentage: String(settings.benefitsPercentage ?? 20),
        savingsForChargesPercentage: String(settings.savingsForChargesPercentage ?? 10),
    };

    const mutation = useMutation({
        mutationFn: updateDailyIncomeSettings,
        onSuccess: (saved) => {
            queryClient.setQueryData(['daily-income-settings'], saved);
            queryClient.invalidateQueries({ queryKey: ['daily-income'] });
            queryClient.invalidateQueries({ queryKey: ['daily-income-summary'] });
            queryClient.invalidateQueries({ queryKey: ['income-report'] });
            openToast(tCommon('success'), t('dailyIncomeSaved'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const form = useForm({
        defaultValues: initialValues,
        onSubmit: async ({ value }) => {
            const charges = Number(value.chargesPercentage);
            const savings = Number(value.savingsPercentage);
            const benefits = Number(value.benefitsPercentage);
            const savingsForCharges = Number(value.savingsForChargesPercentage);
            const sum = Math.round((charges + savings + benefits + savingsForCharges) * 100) / 100;
            if (sum !== 100) {
                openToast(tCommon('error'), t('allocationTotalError', { total: sum }), { type: EToastType.ERROR });
                return;
            }
            await mutation.mutateAsync({
                chargesPercentage: charges,
                savingsPercentage: savings,
                benefitsPercentage: benefits,
                savingsForChargesPercentage: savingsForCharges,
            });
        },
    });

    useEffect(() => {
        form.reset({
            chargesPercentage: String(settings.chargesPercentage ?? 50),
            savingsPercentage: String(settings.savingsPercentage ?? 20),
            benefitsPercentage: String(settings.benefitsPercentage ?? 20),
            savingsForChargesPercentage: String(settings.savingsForChargesPercentage ?? 10),
        });
    }, [settings, form]);

    const values = useStore(form.store, (state) => state.values);
    const dirty = BUCKETS.some((bucket) => values[bucket.key] !== initialValues[bucket.key]);
    useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

    const percentValidator = ({ value }: { value: string }) => {
        const n = Number(value);
        return !Number.isFinite(n) || n < 0 || n > 100 ? '0 - 100%' : undefined;
    };

    return (
        <Div>
            <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <form.Subscribe selector={(state) => state.values}>
                    {(values) => {
                        const total =
                            Math.round(BUCKETS.reduce((sum, bucket) => sum + toPercent(values[bucket.key]), 0) * 100) /
                            100;
                        const diff = Math.round((100 - total) * 100) / 100;
                        const isValid = diff === 0;

                        let statusText = t('allocationValid');
                        if (diff > 0) statusText = t('allocationRemaining', { value: diff });
                        if (diff < 0) statusText = t('allocationOver', { value: Math.abs(diff) });

                        return (
                            <Div className="bg-primary-500 px-5 pb-5 pt-4 sm:px-6">
                                <Div className="flex flex-wrap items-start justify-between gap-4">
                                    <Div className="flex min-w-0 flex-col gap-0.5">
                                        <Label as="h2" variant={EVariantLabel.h6} color="text-white" className="font-bold!">
                                            {t('dailyIncomeTitle')}
                                        </Label>
                                        <Label variant={EVariantLabel.caption} color="text-white" className="opacity-80">
                                            {t('dailyIncomeSubtitle')}
                                        </Label>
                                    </Div>
                                    <Div className="flex items-baseline gap-2">
                                        <Label
                                            as="p"
                                            variant={EVariantLabel.h2}
                                            color="text-white"
                                            className="font-bold! leading-none tabular-nums"
                                        >
                                            {total}%
                                        </Label>
                                    </Div>
                                </Div>

                                <Div className="mt-4 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-white/15">
                                    {BUCKETS.map((bucket) => {
                                        const width = Math.min(100, Math.max(0, toPercent(values[bucket.key])));
                                        if (width === 0) return null;
                                        return (
                                            <Div
                                                key={bucket.key}
                                                className={`${bucket.swatch} transition-all duration-300 first:rounded-s-full last:rounded-e-full`}
                                                style={{ width: `${width}%` }}
                                            />
                                        );
                                    })}
                                </Div>

                                <Div className="mt-3 flex items-center gap-2">
                                    <Icon
                                        name={isValid ? IconComponentsEnum.checkCircle : IconComponentsEnum.alert}
                                        size={ESize.xs}
                                        color="text-white"
                                    />
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-white"
                                        className="font-medium"
                                    >
                                        {statusText}
                                    </Label>
                                </Div>
                            </Div>
                        );
                    }}
                </form.Subscribe>

                <Div className="divide-y divide-gray-100">
                    {BUCKETS.map((bucket) => (
                        <form.Field key={bucket.key} name={bucket.key} validators={{ onChange: percentValidator }}>
                            {({ state, handleChange }) => (
                                <Div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2.5 px-5 py-3.5 sm:grid-cols-[13rem_1fr_7rem] sm:px-6">
                                    <Div className="flex min-w-0 items-center gap-2.5">
                                        <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${bucket.swatch}`} />
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-900"
                                            className="truncate font-medium"
                                        >
                                            {t(`buckets.${bucket.label}`)}
                                        </Label>
                                    </Div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        step={1}
                                        aria-label={t(`buckets.${bucket.label}`)}
                                        value={Math.min(100, Math.max(0, toPercent(state.value)))}
                                        onChange={(e) => handleChange(e.target.value)}
                                        className={`order-last col-span-2 h-1.5 w-full cursor-pointer sm:order-none sm:col-span-1 ${bucket.accent}`}
                                    />
                                    <Input
                                        id={`settings-${bucket.key}`}
                                        size={EInputSize.small}
                                        type={EInputType.number}
                                        value={state.value}
                                        onChange={(e) => handleChange(e.target.value)}
                                        error={!!state.meta.errors?.length}
                                        containerClassName="w-24 sm:w-full"
                                        className="tabular-nums"
                                        suffix={
                                            <Label variant={EVariantLabel.caption} color="text-gray-400" className="pe-2">
                                                %
                                            </Label>
                                        }
                                    />
                                </Div>
                            )}
                        </form.Field>
                    ))}
                </Div>
            </section>

            <UnsavedBar
                visible={dirty}
                isSaving={mutation.isPending}
                onDiscard={() => form.reset(initialValues)}
                onSave={() => form.handleSubmit()}
            />
        </Div>
    );
}

function CaisseSettingsForm({
    settings,
    onDirtyChange,
}: Readonly<{ settings: PosSettings; onDirtyChange: DirtyReport }>) {
    const t = useTranslations('settings');
    const tCommon = useTranslations('common');
    const queryClient = useQueryClient();
    const { openToast } = useToast();

    const initialValues = {
        defaultOpeningCash: String(settings.defaultOpeningCash),
        allowCashierOverride: settings.allowCashierOverride,
        syncDailyIncome: settings.syncDailyIncome,
    };

    const mutation = useMutation({
        mutationFn: updatePosSettings,
        onSuccess: (saved) => {
            queryClient.setQueryData(['pos-settings'], saved);
            openToast(tCommon('success'), t('saved'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR }),
    });

    const form = useForm({
        defaultValues: initialValues,
        onSubmit: async ({ value }) => {
            await mutation.mutateAsync({
                defaultOpeningCash: Number(value.defaultOpeningCash.replace(',', '.')),
                allowCashierOverride: value.allowCashierOverride,
                syncDailyIncome: value.syncDailyIncome,
            });
        },
    });

    useEffect(() => {
        form.reset({
            defaultOpeningCash: String(settings.defaultOpeningCash),
            allowCashierOverride: settings.allowCashierOverride,
            syncDailyIncome: settings.syncDailyIncome,
        });
    }, [settings, form]);

    const values = useStore(form.store, (state) => state.values);
    const dirty =
        values.defaultOpeningCash !== initialValues.defaultOpeningCash ||
        values.allowCashierOverride !== initialValues.allowCashierOverride ||
        values.syncDailyIncome !== initialValues.syncDailyIncome;
    useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

    return (
        <Div>
            <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <PanelHeader icon={IconComponentsEnum.shoppingCart} title={t('caisseTitle')} subtitle={t('caisseSubtitle')} />

                <Div className="divide-y divide-gray-100">
                    <form.Field
                        name="defaultOpeningCash"
                        validators={{
                            onSubmit: ({ value }) => {
                                const amount = Number(value.replace(',', '.'));
                                return Number.isFinite(amount) && amount >= 0 ? undefined : t('invalidAmount');
                            },
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                                <Div className="flex min-w-0 flex-col gap-0.5">
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                                        {t('openingCash')}
                                    </Label>
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color={state.meta.errors?.length ? 'text-danger-600' : 'text-gray-500'}
                                    >
                                        {state.meta.errors?.[0] ? String(state.meta.errors[0]) : t('openingCashHint')}
                                    </Label>
                                </Div>
                                <Input
                                    id="settings-opening-cash"
                                    size={EInputSize.small}
                                    type={EInputType.number}
                                    value={state.value}
                                    onChange={(e) => handleChange(e.target.value)}
                                    error={!!state.meta.errors?.length}
                                    containerClassName="sm:w-40 shrink-0"
                                    className="tabular-nums"
                                    suffix={
                                        <Label variant={EVariantLabel.caption} color="text-gray-400" className="pe-2">
                                            DT
                                        </Label>
                                    }
                                />
                            </Div>
                        )}
                    </form.Field>

                    <form.Field name="allowCashierOverride">
                        {({ state, handleChange }) => (
                            <Div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                                <Div className="flex min-w-0 flex-col gap-0.5">
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                                        {t('allowOverride')}
                                    </Label>
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('allowOverrideHint')}
                                    </Label>
                                </Div>
                                <Toggle id="settings-allow-override" label={t('allowOverride')} checked={state.value} onChange={handleChange} />
                            </Div>
                        )}
                    </form.Field>

                    <form.Field name="syncDailyIncome">
                        {({ state, handleChange }) => (
                            <Div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                                <Div className="flex min-w-0 flex-col gap-0.5">
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                                        {t('syncDailyIncome')}
                                    </Label>
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('syncDailyIncomeHint')}
                                    </Label>
                                </Div>
                                <Toggle id="settings-sync-daily-income" label={t('syncDailyIncome')} checked={state.value} onChange={handleChange} />
                            </Div>
                        )}
                    </form.Field>
                </Div>
            </section>

            <UnsavedBar
                visible={dirty}
                isSaving={mutation.isPending}
                onDiscard={() => form.reset(initialValues)}
                onSave={() => form.handleSubmit()}
            />
        </Div>
    );
}

const MAX_TIERS = 20;
const MAX_THRESHOLD = 365;
const TIER_ROW = 'sm:grid-cols-[6rem_minmax(0,1fr)_9rem_minmax(0,1.2fr)_2.25rem]';

type TierField = 'threshold' | 'label' | 'product';

/** What the server would reject, found here first so the message sits next to the field. */
function tierProblem(
    tier: PresenceRewardTierInput,
    t: ReturnType<typeof useTranslations<'settings.presence'>>,
): { field: TierField; message: string } | undefined {
    if (tier.threshold > MAX_THRESHOLD) return { field: 'threshold', message: t('errors.thresholdMax', { max: MAX_THRESHOLD }) };
    if (!tier.label.trim()) return { field: 'label', message: t('errors.labelRequired') };
    if (!tier.productId) return { field: 'product', message: t('errors.productRequired') };
    return undefined;
}

function PresenceTierEditor({
    title,
    hint,
    track,
    tiers,
    products,
    onChange,
}: Readonly<{
    title: string;
    hint: string;
    track: PresenceTierTrack;
    tiers: PresenceRewardTierInput[];
    products: PosProduct[];
    onChange: (next: PresenceRewardTierInput[]) => void;
}>) {
    const t = useTranslations('settings.presence');
    const kindOptions = [
        { value: 'pass', label: t('kindPass') },
        { value: 'buvette', label: t('kindBuvette') },
    ];
    // A pass gift is a multi-day product; a buvette gift is everything else.
    const productOptions = (kind: 'pass' | 'buvette') =>
        products
            .filter((product) => (kind === 'pass') === (product.subscriptionDuration != null))
            .map((product) => ({ value: product.id, label: product.name }));

    const patch = (index: number, partial: Partial<PresenceRewardTierInput>) => {
        onChange(tiers.map((tier, i) => (i === index ? { ...tier, ...partial } : tier)));
    };
    const duplicated = (tier: PresenceRewardTierInput, index: number) =>
        tiers.some((other, i) => i !== index && other.threshold === tier.threshold);

    return (
        // No overflow-hidden here: the product dropdown's list is absolutely positioned and would be clipped.
        <section className="rounded-2xl border border-gray-200 bg-white">
            <Div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                <Div className="flex min-w-0 flex-col gap-0.5">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold!">
                        {title}
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                        {hint}
                    </Label>
                </Div>
                <Button
                    id={`presence-add-${track}`}
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    text={t('addTier')}
                    disabled={tiers.length >= MAX_TIERS}
                    onClick={() => onChange([...tiers, emptyPresenceTier(track.replace('Tiers', ''))])}
                />
            </Div>
            {tiers.length === 0 ? (
                <Div className="border-t border-gray-100 px-5 py-5 sm:px-6">
                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                        {t('emptyTiers')}
                    </Label>
                </Div>
            ) : (
                <Div className="border-t border-gray-100">
                    <Div className={`hidden items-center gap-3 px-5 pt-3 sm:grid sm:px-6 ${TIER_ROW}`}>
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {t('tierThreshold')}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {t('tierLabel')}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {t('tierKind')}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {t('tierProduct')}
                        </Label>
                        <span />
                    </Div>
                    <Div className="divide-y divide-gray-100">
                        {tiers.map((tier, index) => {
                            const problem = tierProblem(tier, t);
                            const duplicate = !problem && duplicated(tier, index);
                            return (
                                <Div key={`${track}-${tier.key}-${index}`} className="px-5 py-2.5 sm:px-6">
                                    <Div
                                        className={`grid grid-cols-[5.5rem_minmax(0,1fr)_2.25rem] items-center gap-x-3 gap-y-2 ${TIER_ROW}`}
                                    >
                                        <Input
                                            id={`${track}-threshold-${index}`}
                                            size={EInputSize.small}
                                            type={EInputType.number}
                                            placeholder={t('tierThreshold')}
                                            suffix={<span className="text-xs text-gray-500">{t('thresholdUnit')}</span>}
                                            value={String(tier.threshold)}
                                            error={problem?.field === 'threshold'}
                                            onChange={(e) => {
                                                const n = Number(e.target.value);
                                                patch(index, { threshold: Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1 });
                                            }}
                                        />
                                        <Input
                                            id={`${track}-label-${index}`}
                                            size={EInputSize.small}
                                            placeholder={t('tierLabel')}
                                            value={tier.label}
                                            error={problem?.field === 'label'}
                                            onChange={(e) => patch(index, { label: e.target.value })}
                                        />
                                        <Div className="order-last col-span-2 sm:order-none sm:col-span-1">
                                            <Dropdown
                                                size={EInputSize.small}
                                                options={kindOptions}
                                                value={tier.rewardKind}
                                                onChange={(value) =>
                                                    patch(index, {
                                                        rewardKind: value === 'pass' ? 'pass' : 'buvette',
                                                        productId: '',
                                                    })
                                                }
                                            />
                                        </Div>
                                        <Div className="order-last col-span-3 sm:order-none sm:col-span-1">
                                            <Dropdown
                                                size={EInputSize.small}
                                                options={productOptions(tier.rewardKind)}
                                                value={tier.productId || undefined}
                                                onChange={(value) => patch(index, { productId: String(value) })}
                                                searchable
                                                placeholder={t('tierProduct')}
                                            />
                                        </Div>
                                        <IconButton
                                            id={`${track}-remove-${index}`}
                                            icon="trash"
                                            label={t('removeTier')}
                                            color="text-gray-500"
                                            className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto"
                                            onClick={() => onChange(tiers.filter((_, i) => i !== index))}
                                        />
                                    </Div>
                                    {problem || duplicate ? (
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color={problem ? 'text-danger-600' : 'text-warning-700'}
                                            className="mt-1 block"
                                        >
                                            {problem?.message ?? t('errors.thresholdDuplicate', { count: tier.threshold })}
                                        </Label>
                                    ) : null}
                                </Div>
                            );
                        })}
                    </Div>
                </Div>
            )}
        </section>
    );
}

function PresenceSettingsForm({
    settings,
    products,
    onDirtyChange,
}: Readonly<{ settings: PresenceRewardSettings; products: PosProduct[]; onDirtyChange: DirtyReport }>) {
    const tp = useTranslations('settings.presence');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [draft, setDraft] = useState<PresenceRewardSettings>(settings);
    const [shownSettings, setShownSettings] = useState(settings);
    if (settings !== shownSettings) {
        setShownSettings(settings);
        setDraft(settings);
    }

    const mutation = useMutation({
        mutationFn: updatePresenceRewardSettings,
        onSuccess: async (data) => {
            setDraft(data);
            await queryClient.invalidateQueries({ queryKey: ['presence-reward-settings'] });
            openToast(tCommon('success'), tp('saved'), { type: EToastType.SUCCESS });
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || tCommon('error'), { type: EToastType.ERROR });
        },
    });

    const save = () => {
        const tiers = [...draft.stampTiers, ...draft.monthlyTiers, ...draft.streakTiers];
        const problem = tiers.map((tier) => tierProblem(tier, tp)).find(Boolean);
        if (problem) {
            openToast(tCommon('error'), problem.message, { type: EToastType.ERROR });
            return;
        }
        mutation.mutate(draft);
    };

    const dirty =
        draft.enabled !== settings.enabled ||
        JSON.stringify(draft.stampTiers) !== JSON.stringify(settings.stampTiers) ||
        JSON.stringify(draft.monthlyTiers) !== JSON.stringify(settings.monthlyTiers) ||
        JSON.stringify(draft.streakTiers) !== JSON.stringify(settings.streakTiers);
    useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

    return (
        <Div className="flex flex-col gap-4">
            <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <PanelHeader
                    icon={IconComponentsEnum.calendar}
                    title={tp('title')}
                    subtitle={tp('subtitle')}
                />
                <Div className="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-medium">
                        {tp('enabled')}
                    </Label>
                    <Toggle
                        id="settings-presence-enabled"
                        label={tp('enabled')}
                        checked={draft.enabled}
                        onChange={(enabled) => setDraft((prev) => ({ ...prev, enabled }))}
                    />
                </Div>
            </section>

            <PresenceTierEditor
                title={tp('stampTitle')}
                hint={tp('stampHint')}
                track="stampTiers"
                tiers={draft.stampTiers}
                products={products}
                onChange={(stampTiers) => setDraft((prev) => ({ ...prev, stampTiers }))}
            />
            <PresenceTierEditor
                title={tp('monthlyTitle')}
                hint={tp('monthlyHint')}
                track="monthlyTiers"
                tiers={draft.monthlyTiers}
                products={products}
                onChange={(monthlyTiers) => setDraft((prev) => ({ ...prev, monthlyTiers }))}
            />
            <PresenceTierEditor
                title={tp('streakTitle')}
                hint={tp('streakHint')}
                track="streakTiers"
                tiers={draft.streakTiers}
                products={products}
                onChange={(streakTiers) => setDraft((prev) => ({ ...prev, streakTiers }))}
            />

            <UnsavedBar
                visible={dirty}
                isSaving={mutation.isPending}
                onDiscard={() => setDraft(settings)}
                onSave={save}
            />
        </Div>
    );
}

export default function SettingsPage() {
    const t = useTranslations('settings');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });
    const activeTab = useSettingsSection();
    const [dirty, setDirty] = useState({ allocation: false, caisse: false, presence: false, wheel: false, hours: false });
    const markAllocation = useCallback((value: boolean) => setDirty((d) => ({ ...d, allocation: value })), []);
    const markCaisse = useCallback((value: boolean) => setDirty((d) => ({ ...d, caisse: value })), []);
    const markPresence = useCallback((value: boolean) => setDirty((d) => ({ ...d, presence: value })), []);
    const markWheel = useCallback((value: boolean) => setDirty((d) => ({ ...d, wheel: value })), []);
    const markHours = useCallback((value: boolean) => setDirty((d) => ({ ...d, hours: value })), []);

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Launcher);
    }, [isAdmin, router]);

    const {
        data: posData,
        isLoading: isPosLoading,
        error: posError,
    } = useQuery({
        queryKey: ['pos-settings'],
        queryFn: fetchPosSettings,
        enabled: isAdmin,
    });

    const {
        data: incomeSettings,
        isLoading: isIncomeLoading,
        error: incomeError,
    } = useQuery({
        queryKey: ['daily-income-settings'],
        queryFn: fetchDailyIncomeSettings,
        enabled: isAdmin,
    });

    const {
        data: presenceSettings,
        isLoading: isPresenceLoading,
        error: presenceError,
    } = useQuery({
        queryKey: ['presence-reward-settings'],
        queryFn: fetchPresenceRewardSettings,
        enabled: isAdmin,
    });

    const {
        data: posProducts,
        isLoading: isProductsLoading,
        error: productsError,
    } = useQuery({
        queryKey: ['pos-products-available'],
        queryFn: fetchAvailablePosProducts,
        enabled: isAdmin,
    });

    if (!isAdmin) return null;

    const renderContent = () => {
        if (isPosLoading || isIncomeLoading || isPresenceLoading || isProductsLoading) {
            return (
                <Div className="flex justify-center py-16">
                    <Spinner color="text-primary-500" size="lg" />
                </Div>
            );
        }
        if (
            posError ||
            incomeError ||
            presenceError ||
            productsError ||
            !posData ||
            !incomeSettings ||
            !presenceSettings ||
            !posProducts
        ) {
            const err = posError ?? incomeError ?? presenceError ?? productsError;
            return (
                <Label variant={EVariantLabel.bodySmall} color="text-danger-600">
                    {err instanceof Error ? err.message : tCommon('error')}
                </Label>
            );
        }
        return (
            <SettingsFrame dirty={dirty}>
                    <Div className={activeTab === 'allocation' ? '' : 'hidden'}>
                        <DailyIncomeSettingsForm settings={incomeSettings} onDirtyChange={markAllocation} />
                    </Div>
                    <Div className={activeTab === 'caisse' ? '' : 'hidden'}>
                        <CaisseSettingsForm settings={posData} onDirtyChange={markCaisse} />
                    </Div>
                    <Div className={activeTab === 'presence' ? '' : 'hidden'}>
                        <PresenceSettingsForm
                            settings={presenceSettings}
                            products={posProducts}
                            onDirtyChange={markPresence}
                        />
                    </Div>
                    <Div className={activeTab === 'wheel' ? '' : 'hidden'}>
                        <OrganismWheelSettings products={posProducts} onDirtyChange={markWheel} />
                    </Div>
                    <Div className={activeTab === 'hours' ? '' : 'hidden'}>
                        <OrganismOpeningCalendarSettings onDirtyChange={markHours} />
                    </Div>
            </SettingsFrame>
        );
    };

    return <LayoutWrapper title={t('title')} subTitle={t('subtitle')} mainSection={renderContent()} />;
}
