'use client';

import { useTranslations } from 'next-intl';
import { useFailedLoads } from '@/hooks/useFailedLoads';

/** One notice for every screen: some data is missing or out of date, with a way to reload it. */
export default function LoadErrorBanner() {
    const t = useTranslations('common');
    const { failed, retry } = useFailedLoads();
    if (!failed) return null;

    return (
        <div
            role="alert"
            className="fixed inset-x-3 bottom-20 z-[11000] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg md:bottom-4"
        >
            <span className="min-w-0 flex-1">{t('loadFailed')}</span>
            <button
                type="button"
                onClick={retry}
                className="shrink-0 cursor-pointer rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800"
            >
                {t('retry')}
            </button>
        </div>
    );
}
