'use client';

import { useMemo } from 'react';
import { useLocale } from 'next-intl';
import { createTranslator, isLocale, DEFAULT_LOCALE, type Locale } from '@/features/espace-games/lib/i18n';

export function useTranslation() {
    const appLocale = useLocale();
    const locale: Locale = isLocale(appLocale) ? appLocale : DEFAULT_LOCALE;
    const t = useMemo(() => createTranslator(locale), [locale]);
    return { locale, t };
}
