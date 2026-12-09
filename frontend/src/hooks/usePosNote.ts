'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { isEspaceOrderNote } from '@/lib/pos-api';

/** A note as it should be read: student-space markers become their label, free text stays as typed. */
export function usePosNote() {
    const t = useTranslations('pos.sales.espaceOrigin');
    return useCallback(
        (note: string | null | undefined): string => {
            if (!note) return '';
            const marker = note.split('|')[0];
            if (marker === 'ESPACE_ENTER') return t('ESPACE_ENTER');
            return isEspaceOrderNote(marker) ? t(marker) : note;
        },
        [t],
    );
}
