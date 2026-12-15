'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Modal from '@/components/Primitives/Modal/Modal';
import { useCurrentModal } from '@/contexts/ModalContext';
import { useDialog } from '@/hooks/useDialog';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import IConfirmationModalProps from '@/interfaces/Modals/IConfirmationModalProps/IConfirmationModalProps';
import { EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { ELabelColor } from '@/theme/labelColors';

const ConfirmationModal = ({ overlay, ...props }: IConfirmationModalProps) => {
    const t = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const titleId = useId();

    const handleCancel = () => {
        props.onCancel?.();
        if (!overlay) closeModal();
    };
    const handleSubmit = () => {
        props.onSubmit?.();
    };
    const dismiss = props.isLoading ? undefined : handleCancel;
    const overlayRef = useDialog(dismiss);

    const iconName = props.icon ?? (props.danger ? IconComponentsEnum.trash : IconComponentsEnum.alert);
    const iconBgColor = props.iconBgColor ?? (props.danger ? 'bg-danger-100' : 'bg-warning-100');
    const iconColor = props.iconColor ?? (props.danger ? 'text-danger-600' : 'text-warning-700');

    const modalContent = (
        <Div className="w-full flex flex-col gap-5">
            <Div className={`flex items-center justify-center w-12 h-12 rounded-full shrink-0 ${iconBgColor}`}>
                <Icon
                    name={iconName}
                    color={iconColor as ELabelColor}
                    size={ESize.md}
                />
            </Div>

            <Div id={titleId} className="flex flex-col gap-1 w-full">
                {props.title && (
                    <Label color="text-primary-500" variant={EVariantLabel.h6}>
                        {props.title}
                    </Label>
                )}
                {props.itemName && (
                    <Label color="text-gray-900" variant={EVariantLabel.bodySmall} className="block font-bold break-words">
                        {props.itemName}
                    </Label>
                )}
                {props.description && (
                    <Label color="text-gray-500" variant={EVariantLabel.bodySmall}>
                        {props.description}
                    </Label>
                )}
            </Div>

            <Div className="w-full flex gap-3 pt-2">
                <Button
                    id="cancel-btn"
                    type={EButtonType.secondary}
                    className="flex-1"
                    text={props.cancelBtnText ?? t('return')}
                    onClick={handleCancel}
                    disabled={props.isLoading}
                />
                <Button
                    id="confirm-btn"
                    type={EButtonType.primary}
                    className={props.danger ? 'flex-1 bg-solid-danger hover:bg-solid-danger hover:brightness-90 active:brightness-90' : 'flex-1'}
                    text={props.submitBtnText ?? t('validate')}
                    isLoading={props.isLoading}
                    loadingText={
                        props.loadingText ?? (props.submitBtnText === t('delete') ? t('deleting') : t('processing'))
                    }
                    onClick={handleSubmit}
                />
            </Div>
        </Div>
    );

    if (overlay) {
        return (
            // A bottom sheet on phones, a centred card from tablet up.
            <Div
                className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 tablet:items-center tablet:p-4"
                onClickSelf={() => dismiss?.()}
            >
                <div
                    ref={overlayRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={titleId}
                    className="w-full rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lg tablet:w-[min(92vw,400px)] tablet:rounded-xxl tablet:pb-6"
                    onClick={(e) => e.stopPropagation()}
                >
                    {modalContent}
                </div>
            </Div>
        );
    }

    return (
        <Modal
            title=""
            canClose={false}
            canCloseOnClickOutisde={false}
            className={props.containerClassName ?? 'w-[min(92vw,400px)] bg-white rounded-xxl shadow-lg'}
            isDrawer={false}
            ariaLabelledBy={titleId}
            onEscape={dismiss}
        >
            {modalContent}
        </Modal>
    );
};

export default ConfirmationModal;
