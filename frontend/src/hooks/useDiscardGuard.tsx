'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';

/**
 * Asks before unsaved work is thrown away. Wrap every "leave" action (Back, Cancel, close, section
 * switch) in `guard`, and render `dialog` somewhere in the component. A reload or tab close shows the
 * browser's own warning. Inside `Modal`, pass `isDirty` to the modal instead.
 */
export function useDiscardGuard(isDirty: boolean) {
    const t = useTranslations('common');
    const [pending, setPending] = useState<(() => void) | null>(null);

    useEffect(() => {
        if (!isDirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [isDirty]);

    const guard = useCallback(
        (leave: () => void) => {
            if (isDirty) setPending(() => leave);
            else leave();
        },
        [isDirty],
    );

    const dialog = pending ? (
        <ConfirmationModal
            overlay
            title={t('discardTitle')}
            description={t('discardBody')}
            cancelBtnText={t('keepEditing')}
            submitBtnText={t('discardConfirm')}
            onCancel={() => setPending(null)}
            onSubmit={() => {
                setPending(null);
                pending();
            }}
        />
    ) : null;

    return { guard, dialog };
}
