'use client';

import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import { useCurrentModal } from '@/contexts/ModalContext';
import { useDiscardGuard } from '@/hooks/useDiscardGuard';
import { EButtonSize, EButtonType } from '@/Enum/Enum';

/** The footer "Cancel" of a form dialog: asks first when something was typed. */
export default function FormCancelButton({
    id,
    isDirty,
}: Readonly<{ id: string; isDirty: boolean }>) {
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const { guard, dialog } = useDiscardGuard(isDirty);

    return (
        <>
            <Button
                id={id}
                type={EButtonType.secondary}
                size={EButtonSize.medium}
                text={tCommon('cancel')}
                onClick={() => guard(closeModal)}
                className="flex-1"
            />
            {dialog}
        </>
    );
}
