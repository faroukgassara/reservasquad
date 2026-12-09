'use client';

import { useTranslations } from 'next-intl';

/** Sits by the Save button while something has not been saved. */
export default function PosUnsavedChip() {
    const t = useTranslations('pos.documents');
    return (
        <span role="status" className="me-auto rounded-full border border-warning-200 bg-warning-50 px-3 py-1 text-xs font-semibold text-warning-800">
            {t('unsaved')}
        </span>
    );
}
