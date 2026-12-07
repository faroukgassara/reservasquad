'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

/** Shown when a page crashes: says so, and offers to try again instead of a blank screen. */
export default function RouteError({ error, retry }: Readonly<{ error: unknown; retry: () => void }>) {
    const t = useTranslations('common');

    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 px-4 text-center">
            <h2 className="text-lg font-semibold text-gray-900">{t('pageErrorTitle')}</h2>
            <p className="max-w-sm text-sm text-gray-500">{t('pageErrorBody')}</p>
            <button
                type="button"
                onClick={() => retry()}
                className="cursor-pointer rounded-lg bg-primary-500 px-4 py-2 text-sm font-semibold text-white"
            >
                {t('retry')}
            </button>
        </div>
    );
}
