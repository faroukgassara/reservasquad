'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import { EButtonSize, EButtonType, ESize, IconComponentsEnum } from '@/Enum/Enum';

interface PosPrintButtonProps {
    id: string;
    text: string;
    /** Unsaved changes would not be on the paper. */
    disabled: boolean;
    printing: boolean;
    onClick: () => void;
}

export function PosPrintButton({ id, text, disabled, printing, onClick }: Readonly<PosPrintButtonProps>) {
    const tCommon = useTranslations('common');
    return (
        <Button
            id={id}
            type={EButtonType.secondary}
            size={EButtonSize.small}
            iconPosition="left"
            icon={{ name: IconComponentsEnum.printer, size: ESize.sm, color: 'text-primary-500' }}
            text={text}
            disabled={disabled}
            isLoading={printing}
            loadingText={tCommon('preparing')}
            onClick={onClick}
        />
    );
}

export function PosDeleteButton({
    id,
    disabled,
    onClick,
}: Readonly<{ id: string; disabled: boolean; onClick: () => void }>) {
    const tCommon = useTranslations('common');
    return (
        <Button
            id={id}
            type={EButtonType.secondary}
            size={EButtonSize.small}
            iconPosition="left"
            icon={{ name: IconComponentsEnum.trash, size: ESize.sm, color: 'text-danger-600' }}
            text={tCommon('delete')}
            disabled={disabled}
            onClick={onClick}
        />
    );
}
