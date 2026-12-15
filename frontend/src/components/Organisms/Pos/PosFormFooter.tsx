'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import PosUnsavedChip from '@/components/Organisms/Pos/PosUnsavedChip';
import { EButtonSize, EButtonType } from '@/Enum/Enum';

interface PosFormFooterProps {
    id: string;
    onCancel: () => void;
    onSave: () => void;
    isSaving?: boolean;
    disabled?: boolean;
    dirty?: boolean;
}

export default function PosFormFooter({ id, onCancel, onSave, isSaving = false, disabled = false, dirty = false }: Readonly<PosFormFooterProps>) {
    const tCommon = useTranslations('common');
    return (
        <Div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 p-4 sm:p-5">
            {dirty ? <PosUnsavedChip /> : null}
            <Button
                id={`${id}-cancel`}
                type={EButtonType.secondary}
                size={EButtonSize.medium}
                text={tCommon('cancel')}
                onClick={onCancel}
                className="flex-1 sm:flex-none"
            />
            <Button
                id={`${id}-save`}
                type={EButtonType.primary}
                size={EButtonSize.medium}
                text={tCommon('save')}
                isLoading={isSaving}
                loadingText={tCommon('saving')}
                disabled={disabled}
                onClick={onSave}
                className="flex-1 sm:flex-none"
            />
        </Div>
    );
}
