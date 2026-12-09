'use client';

import { useTranslations } from 'next-intl';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

export default function LocaleNotFound() {
    const t = useTranslations();

    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-gray-25 px-4 text-center">
            <BrandLogo alt={t('common.brandLogoAlt')} height={36} className="h-9 w-auto object-contain" priority />
            <p aria-hidden className="text-5xl font-bold text-primary-500">
                404
            </p>
            <div>
                <h1 className="text-lg font-semibold text-gray-900">{t('common.notFoundTitle')}</h1>
                <p className="mt-1 max-w-sm text-sm text-gray-500">{t('common.notFoundBody')}</p>
            </div>
            {/* The home route sends each visitor to their own space, or to the sign-in. */}
            <Link
                href={Routes.Home}
                className="ds-btn inline-flex min-h-11 items-center rounded-xl bg-primary-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
            >
                {t('auth.backToHome')}
            </Link>
        </main>
    );
}
