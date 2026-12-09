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
import ImageUpload from '@/components/Primitives/ImageUpload/ImageUpload';
import FormCancelButton from '@/components/Modals/FormCancelButton/FormCancelButton';
import { useFormDirty } from '@/hooks/useFormDirty';
import { useCurrentModal } from '@/contexts/ModalContext';
import { EButtonSize, EButtonType, EInputType } from '@/Enum/Enum';
import type { RoomRecord } from '@/lib/room-api';

export interface RoomFormValues {
    name: string;
    capacity: string;
    pricePerHour: string;
    imageUrl?: string;
}

interface RoomFormModalProps {
    mode: 'create' | 'edit';
    room?: RoomRecord | null;
    onSubmit: (values: RoomFormValues) => Promise<void>;
    isLoading?: boolean;
}

export default function RoomFormModal({
    mode,
    room,
    onSubmit,
    isLoading = false,
}: Readonly<RoomFormModalProps>) {
    const t = useTranslations('admin.rooms');
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const isEdit = mode === 'edit';

    const defaultValues = {
        name: room?.name ?? '',
        capacity: room ? String(room.capacity) : '1',
        pricePerHour: room ? String(room.pricePerHour) : '0',
        imageUrl: room?.imageUrl ?? '',
    };

    const form = useForm({
        defaultValues,
        onSubmit: async ({ value }) => {
            await onSubmit(value as RoomFormValues);
            closeModal();
        },
    });

    useEffect(() => {
        if (!room) return;
        form.setFieldValue('name', room.name);
        form.setFieldValue('capacity', String(room.capacity));
        form.setFieldValue('pricePerHour', String(room.pricePerHour));
        form.setFieldValue('imageUrl', room.imageUrl ?? '');
    }, [room, form]);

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
                        name="name"
                        validators={{
                            onSubmit: ({ value }) => (value?.trim() ? undefined : t('nameRequired')),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('name')}
                                value={state.value}
                                id="room-name"
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                            />
                        )}
                    </form.Field>
                    <form.Field
                        name="capacity"
                        validators={{
                            onSubmit: ({ value }) =>
                                Number(value) >= 1 ? undefined : t('capacityInvalid'),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('capacity')}
                                value={state.value}
                                id="room-capacity"
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                                type={EInputType.intNumber}
                            />
                        )}
                    </form.Field>
                    <form.Field
                        name="pricePerHour"
                        validators={{
                            onSubmit: ({ value }) =>
                                value.trim() && Number(value) >= 0 ? undefined : t('priceInvalid'),
                        }}
                    >
                        {({ state, handleChange }) => (
                            <Input
                                label={t('pricePerHour')}
                                value={state.value}
                                id="room-price-per-hour"
                                onChange={(e) => handleChange(e.target.value)}
                                required
                                hintText={state.meta.errors?.[0]}
                                error={!!state.meta.errors?.length}
                                type={EInputType.number}
                                suffix={<span className="pe-2 text-sm text-gray-500">DT</span>}
                            />
                        )}
                    </form.Field>
                    <form.Field name="imageUrl">
                        {({ state, handleChange }) => (
                            <ImageUpload
                                id="room-image"
                                label={t('image')}
                                value={state.value}
                                uploadEndpoint="/api/rooms/upload"
                                onChange={handleChange}
                                onClear={() => handleChange('')}
                            />
                        )}
                    </form.Field>
                </DrawerScrollContent>
                <DrawerActions>
                    <FormCancelButton id="room-cancel" isDirty={isDirty} />
                    <Button
                        id="room-submit"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        text={tCommon('save')}
                        isLoading={isLoading}
                        onClick={() => form.handleSubmit()}
                        className="flex-1"
                    />
                </DrawerActions>
            </DrawerForm>
        </Modal>
    );
}
