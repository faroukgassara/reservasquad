'use client';

import { useEffect } from 'react';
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
import { EButtonSize, EButtonType, EInputType } from '@/Enum/Enum';
import type { ProfessorRecord } from '@/lib/professor-api';

export interface ProfessorFormValues {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    specialty: string;
    specialPrice: string;
}

interface ProfessorFormModalProps {
    mode: 'create' | 'edit';
    professor?: ProfessorRecord | null;
    onSubmit: (values: ProfessorFormValues) => Promise<void>;
    isLoading?: boolean;
}

export default function ProfessorFormModal({
    mode,
    professor,
    onSubmit,
    isLoading = false,
}: Readonly<ProfessorFormModalProps>) {
    const t = useTranslations('admin.professors');
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const isEdit = mode === 'edit';
    // The email is the professor's portal login once the account is active.
    const emailLocked = isEdit && professor?.portalAccess === 'ACTIVE';

    const defaultValues = {
        firstName: professor?.firstName ?? '',
        lastName: professor?.lastName ?? '',
        email: professor?.email ?? '',
        phone: professor?.phone ?? '',
        specialty: professor?.specialty ?? '',
        specialPrice:
            professor?.specialPrice != null ? String(professor.specialPrice) : '',
    };

    const form = useForm({
        defaultValues,
        onSubmit: async ({ value }) => {
            await onSubmit(value as ProfessorFormValues);
            closeModal();
        },
    });

    useEffect(() => {
        if (!professor) return;
        form.setFieldValue('firstName', professor.firstName);
        form.setFieldValue('lastName', professor.lastName);
        form.setFieldValue('email', professor.email ?? '');
        form.setFieldValue('phone', professor.phone ?? '');
        form.setFieldValue('specialty', professor.specialty ?? '');
        form.setFieldValue(
            'specialPrice',
            professor.specialPrice != null ? String(professor.specialPrice) : '',
        );
    }, [professor, form]);

    const isDirty = useFormDirty(form, defaultValues);

    return (
        <Modal
            title={isEdit ? t('edit') : t('create')}
            subTitle={t('subtitle')}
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
                        name="firstName"
                        validators={{
                            onSubmit: ({ value }) => (value?.trim() ? undefined : t('firstNameRequired')),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('firstName')}
                                value={state.value}
                                id="professor-first-name"
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                            />
                        )}
                    </form.Field>
                    <form.Field
                        name="lastName"
                        validators={{
                            onSubmit: ({ value }) => (value?.trim() ? undefined : t('lastNameRequired')),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('lastName')}
                                value={state.value}
                                id="professor-last-name"
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                            />
                        )}
                    </form.Field>
                    <form.Field name="email">
                        {({ state, handleChange }) => (
                            <Input
                                label={t('email')}
                                type={EInputType.email}
                                value={state.value}
                                id="professor-email"
                                disabled={emailLocked}
                                hintText={emailLocked ? t('emailLockedHint') : undefined}
                                onChange={(e) => handleChange(e.target.value)}
                            />
                        )}
                    </form.Field>
                    <form.Field name="phone">
                        {({ state, handleChange }) => (
                            <Input
                                label={t('phone')}
                                value={state.value}
                                id="professor-phone"
                                onChange={(e) => handleChange(e.target.value)}
                            />
                        )}
                    </form.Field>
                    <form.Field name="specialty">
                        {({ state, handleChange }) => (
                            <Input
                                label={t('specialty')}
                                value={state.value}
                                id="professor-specialty"
                                onChange={(e) => handleChange(e.target.value)}
                            />
                        )}
                    </form.Field>
                    <form.Field
                        name="specialPrice"
                        validators={{
                            onSubmit: ({ value }) =>
                                !value.trim() || Number(value) >= 0
                                    ? undefined
                                    : t('specialPriceInvalid'),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('specialPrice')}
                                type={EInputType.number}
                                value={state.value}
                                id="professor-special-price"
                                onChange={(e) => handleChange(e.target.value)}
                                hintText={state.meta.errors?.[0] ?? t('specialPriceHint')}
                                error={!!state.meta.errors?.length}
                                suffix={<span className="pe-2 text-sm text-gray-500">DT</span>}
                            />
                        )}
                    </form.Field>
                </DrawerScrollContent>
                <DrawerActions>
                    <FormCancelButton id="professor-cancel" isDirty={isDirty} />
                    <Button
                        id="professor-submit"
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
