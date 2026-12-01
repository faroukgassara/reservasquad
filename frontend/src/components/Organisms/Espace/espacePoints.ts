'use client';

import { useMemo } from 'react';
import { useLocale } from 'next-intl';

/**
 * Points are fractional (1 DT paid → 1 pt, so 1.7 DT → 1.7 pts) with millime precision.
 * Messages print numbers raw, so every points figure goes through this formatter:
 * no float noise (6.499999), trailing zeros dropped, the locale's decimal separator.
 * Arabic keeps Latin digits like every other figure in the app.
 */
export function pointsFormatter(locale: string) {
    const format = new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : locale, {
        maximumFractionDigits: 3,
    });
    return (value: number) => format.format(Math.round(value * 1000) / 1000);
}

export function useFormatPoints() {
    const locale = useLocale();
    return useMemo(() => pointsFormatter(locale), [locale]);
}

/** How many decimals a points value carries (0–3), so animations settle on the exact figure. */
export function pointsDecimals(value: number): number {
    const rounded = Math.round(value * 1000) / 1000;
    for (let digits = 0; digits < 3; digits += 1) {
        const factor = 10 ** digits;
        if (Math.round(rounded * factor) / factor === rounded) return digits;
    }
    return 3;
}
