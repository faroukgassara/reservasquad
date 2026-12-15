'use client';

import { useForm } from '@tanstack/react-form';
import { useTranslations } from 'next-intl';
import Modal from '@/components/Primitives/Modal/Modal';
import {
    DrawerActions,
    DrawerForm,
    DrawerScrollContent,
} from '@/components/Primitives/DrawerLayout/DrawerLayout';
import Input from '@/components/Primitives/Input/Input';
import Button from '@/components/Primitives/Button/Button';
import FormCancelButton from '@/components/Modals/FormCancelButton/FormCancelButton';
import { useFormDirty } from '@/hooks/useFormDirty';
import { useCurrentModal } from '@/contexts/ModalContext';
import { EButtonSize, EButtonType } from '@/Enum/Enum';
import { parseAmount } from '@/lib/amount';

interface PreviousMonthRestFormModalProps {
    periodLabel: string;
    amount: number;
    onSubmit: (amount: number) => Promise<void>;
    isLoading?: boolean;
}

export default function PreviousMonthRestFormModal({
    periodLabel,
    amount,
    onSubmit,
    isLoading = false,
}: Readonly<PreviousMonthRestFormModalProps>) {
    const t = useTranslations('admin.dailyIncome');
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();

    const defaultValues = { amount: amount ? String(amount) : '' };

    const form = useForm({
        defaultValues,
        onSubmit: async ({ value }) => {
            await onSubmit(parseAmount(value.amount));
            closeModal();
        },
    });

    const isDirty = useFormDirty(form, defaultValues);

    return (
        <Modal
            title={t('previousMonthRest')}
            subTitle={t('previousMonthRestHint', { period: periodLabel })}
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
                        name="amount"
                        validators={{
                            onSubmit: ({ value }) =>
                                !Number.isNaN(parseAmount(value))
                                    ? undefined
                                    : t('amountInvalid'),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('amount')}
                                value={state.value}
                                id="previous-month-rest-amount"
                                inputMode="decimal"
                                suffix={<span className="pe-2 text-sm text-gray-500">DT</span>}
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                            />
                        )}
                    </form.Field>
                </DrawerScrollContent>
                <DrawerActions>
                    <FormCancelButton id="previous-month-rest-cancel" isDirty={isDirty} />
                    <Button
                        id="previous-month-rest-submit"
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
