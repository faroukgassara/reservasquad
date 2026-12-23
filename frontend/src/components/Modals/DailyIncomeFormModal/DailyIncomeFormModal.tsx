'use client';

import { useEffect } from 'react';
import { useForm } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import Modal from '@/components/Primitives/Modal/Modal';
import {
    DrawerActions,
    DrawerForm,
    DrawerScrollContent,
} from '@/components/Primitives/DrawerLayout/DrawerLayout';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import Div from '@/components/Primitives/Div/Div';
import Button from '@/components/Primitives/Button/Button';
import FormCancelButton from '@/components/Modals/FormCancelButton/FormCancelButton';
import { useFormDirty } from '@/hooks/useFormDirty';
import { useCurrentModal } from '@/contexts/ModalContext';
import { EButtonSize, EButtonType, EInputType, EVariantLabel } from '@/Enum/Enum';
import { todayDateInputValue } from '@/lib/credit-api';
import { formatDate, formatDayRange } from '@/lib/format';
import {
    fetchTillIncome,
    formatMoney,
    toDateInputValue,
    type DailyIncomeRecord,
    type DailyIncomeSettings,
} from '@/lib/daily-income-api';

export interface DailyIncomeFormValues {
    date: string;
    totalIncome: string;
}

interface DailyIncomeFormModalProps {
    mode: 'create' | 'edit';
    entry?: DailyIncomeRecord | null;
    /** Auto totals by YYYY-MM-DD from charge/investment lines */
    linesTotalsByDate?: Record<string, { charges: number; investments: number }>;
    onSubmit: (values: DailyIncomeFormValues) => Promise<void>;
    isLoading?: boolean;
    settings?: DailyIncomeSettings | null;
}

function AutoField({ label, value }: Readonly<{ label: string; value: string }>) {
    return (
        <Div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                {label}
            </Label>
            <Label
                variant={EVariantLabel.bodySmall}
                color="text-primary-700"
                className="mt-0.5 block font-semibold"
            >
                {value}
            </Label>
        </Div>
    );
}

/** The till writes its own takings: typing them again would count them twice. */
function TillNotice({ date }: Readonly<{ date: string }>) {
    const t = useTranslations('admin.dailyIncome.till');
    const locale = useLocale();
    const { data: sessions } = useQuery({
        queryKey: ['daily-income-till', date],
        queryFn: () => fetchTillIncome(date),
    });
    if (!sessions?.length) return null;

    return (
        <Div role="status" className="space-y-1 rounded-xl border border-warning-200 bg-warning-50 p-3">
            {sessions.map(({ number, from, to, amount }) => (
                <Label key={number} as="p" variant={EVariantLabel.bodySmall} color="text-gray-900">
                    {to && amount !== null
                        ? t('sent', {
                              amount: formatMoney(amount),
                              days: formatDayRange(from, to, locale, { day: 'numeric', month: 'long' }),
                          })
                        : t('open', { date: formatDate(from, locale, { day: 'numeric', month: 'long' }) })}
                </Label>
            ))}
            <Label as="p" variant={EVariantLabel.caption} color="text-gray-700">
                {t('hint')}
            </Label>
        </Div>
    );
}

export default function DailyIncomeFormModal({
    mode,
    entry,
    linesTotalsByDate = {},
    onSubmit,
    isLoading = false,
    settings,
}: Readonly<DailyIncomeFormModalProps>) {
    const t = useTranslations('admin.dailyIncome');
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const isEdit = mode === 'edit';

    const chargesPct = settings?.chargesPercentage ?? 50;
    const savingsPct = settings?.savingsPercentage ?? 20;
    const benefitsPct = settings?.benefitsPercentage ?? 20;
    const savingsForChargesPct = settings?.savingsForChargesPercentage ?? 10;

    const defaultValues = {
        date: entry ? toDateInputValue(entry.date) : todayDateInputValue(),
        totalIncome: entry ? String(entry.totalIncome) : '',
    };

    const form = useForm({
        defaultValues,
        onSubmit: async ({ value }) => {
            await onSubmit(value as DailyIncomeFormValues);
            closeModal();
        },
    });

    useEffect(() => {
        if (!entry) return;
        form.setFieldValue('date', toDateInputValue(entry.date));
        form.setFieldValue('totalIncome', String(entry.totalIncome));
    }, [entry, form]);

    const isDirty = useFormDirty(form, defaultValues);

    return (
        <Modal
            title={isEdit ? t('editDay') : t('createDay')}
            subTitle={t('dayFormHint', {
                chargesPercent: chargesPct,
                savingsPercent: savingsPct,
                benefitsPercent: benefitsPct,
                savingsForChargesPercent: savingsForChargesPct,
            })}
            canClose
            canCloseOnClickOutisde
            isDrawer
            isDirty={isDirty}
        >
            <DrawerForm
                onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    form.handleSubmit();
                }}
            >
                <DrawerScrollContent>
                    <form.Field
                        name="date"
                        validators={{
                            onSubmit: ({ value }) => (value ? undefined : t('dateRequired')),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <div>
                                <Label
                                    variant={EVariantLabel.bodySmall}
                                    color="text-gray-700"
                                    className="mb-1.5 block"
                                >
                                    {t('date')}
                                </Label>
                                <DatePickerField
                                    id="daily-income-date"
                                    value={state.value}
                                    error={!!state.meta.errors?.length}
                                    onChange={handleChange}
                                />
                                {state.meta.errors?.[0] ? (
                                    <Label
                                        variant={EVariantLabel.hint}
                                        color="text-danger-500"
                                        className="mt-1.5 block"
                                    >
                                        {state.meta.errors[0]}
                                    </Label>
                                ) : null}
                            </div>
                        )}
                    </form.Field>
                    <form.Subscribe selector={(s) => s.values.date}>
                        {(date) => (date && !entry?.posSession ? <TillNotice date={date} /> : null)}
                    </form.Subscribe>
                    <form.Field
                        name="totalIncome"
                        validators={{
                            onSubmit: ({ value }) => {
                                const n = Number(value);
                                if (!value?.trim() || Number.isNaN(n) || n < 0) {
                                    return t('totalIncomeInvalid');
                                }
                                return undefined;
                            },
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('totalIncome')}
                                value={state.value}
                                id="daily-income-total"
                                type={EInputType.number}
                                suffix={<span className="pe-2 text-sm text-gray-500">DT</span>}
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                            />
                        )}
                    </form.Field>

                    <form.Subscribe selector={(s) => [s.values.date, s.values.totalIncome]}>
                        {([date, totalIncome]) => {
                            const income = Number(totalIncome);
                            const hasIncome = Boolean(totalIncome) && !Number.isNaN(income);
                            const savingsShare = hasIncome ? Math.round(income * (savingsPct / 100)) : null;
                            const benefitsShare = hasIncome ? Math.round(income * (benefitsPct / 100)) : null;
                            const savingsForChargesShare = hasIncome
                                ? Math.round(income * (savingsForChargesPct / 100))
                                : null;
                            const fromEntry =
                                entry && toDateInputValue(entry.date) === date
                                    ? {
                                        charges: entry.charges ?? 0,
                                        investments: entry.investments ?? 0,
                                    }
                                    : null;
                            const fromLines = date ? linesTotalsByDate[date] : undefined;
                            const charges = fromEntry?.charges ?? fromLines?.charges ?? 0;
                            const investments =
                                fromEntry?.investments ?? fromLines?.investments ?? 0;
                            const chargesInvestment =
                                Math.round((charges + investments) * 1000) / 1000;

                            return (
                                <Div className="space-y-2">
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-gray-500"
                                        className="block"
                                    >
                                        {t('autoCalculated')}
                                    </Label>
                                    <Div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <AutoField
                                            label={t('savingsWithPercent', { percent: savingsPct })}
                                            value={
                                                savingsShare === null
                                                    ? '—'
                                                    : formatMoney(savingsShare)
                                            }
                                        />
                                        <AutoField
                                            label={t('benefitsWithPercent', { percent: benefitsPct })}
                                            value={
                                                benefitsShare === null
                                                    ? '—'
                                                    : formatMoney(benefitsShare)
                                            }
                                        />
                                        <AutoField
                                            label={t('savingsForChargesWithPercent', { percent: savingsForChargesPct })}
                                            value={
                                                savingsForChargesShare === null
                                                    ? '—'
                                                    : formatMoney(savingsForChargesShare)
                                            }
                                        />
                                        <AutoField
                                            label={t('chargesInvestmentWithPercent', { percent: chargesPct })}
                                            value={formatMoney(chargesInvestment)}
                                        />
                                        <AutoField
                                            label={t('charge')}
                                            value={formatMoney(charges)}
                                        />
                                        <AutoField
                                            label={t('investment')}
                                            value={formatMoney(investments)}
                                        />
                                    </Div>
                                </Div>
                            );
                        }}
                    </form.Subscribe>
                </DrawerScrollContent>
                <DrawerActions>
                    <FormCancelButton id="daily-income-cancel" isDirty={isDirty} />
                    <Button
                        id="daily-income-submit"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        text={tCommon('save')}
                        isLoading={isLoading}
                        loadingText={tCommon('saving')}
                        onClick={() => form.handleSubmit()}
                        className="flex-1"
                    />
                </DrawerActions>
            </DrawerForm>
        </Modal>
    );
}
