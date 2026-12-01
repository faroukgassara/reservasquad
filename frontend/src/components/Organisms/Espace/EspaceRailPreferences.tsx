'use client';

import { useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link, usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

/** Native names, shown as a tooltip and to screen readers; the buttons show the short code. */
const LANGUAGE_NAMES: Record<(typeof routing.locales)[number], string> = {
    en: 'English',
    fr: 'Français',
    ar: 'العربية',
};

// The theme is only known in the browser: render the light state until hydration.
const subscribeNoop = () => () => {};

const TRACK = 'flex items-center gap-0.5 rounded-lg bg-black/20 p-0.5';
const SEGMENT =
    'flex h-8 items-center justify-center rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white';
const SEGMENT_ON = 'bg-white/15 text-white shadow-sm';
const SEGMENT_OFF = 'text-primary-100 hover:bg-white/8 hover:text-white';

/**
 * Language and theme for the navy student-space sidebar: two small segmented controls that fit
 * the rail's width and colours (the app-wide switchers are built for light backgrounds).
 */
export default function EspaceRailPreferences({ className }: Readonly<{ className?: string }>) {
    const locale = useLocale();
    const pathname = usePathname();
    const t = useTranslations('common');
    const { resolvedTheme, setTheme } = useTheme();
    const mounted = useSyncExternalStore(
        subscribeNoop,
        () => true,
        () => false,
    );
    const isDark = mounted && resolvedTheme === 'dark';

    return (
        <div className={twMerge('flex items-center gap-2', className)}>
            <nav aria-label={t('selectLanguage')} className={twMerge(TRACK, 'flex-1')}>
                {routing.locales.map((code) => {
                    const active = code === locale;
                    return (
                        <Link
                            key={code}
                            href={pathname}
                            locale={code}
                            aria-current={active ? 'true' : undefined}
                            aria-label={LANGUAGE_NAMES[code]}
                            title={LANGUAGE_NAMES[code]}
                            className={twMerge(SEGMENT, 'flex-1 uppercase', active ? SEGMENT_ON : SEGMENT_OFF)}
                        >
                            {code}
                        </Link>
                    );
                })}
            </nav>

            <div role="group" aria-label={t('theme')} className={TRACK}>
                {(['light', 'dark'] as const).map((mode) => {
                    const active = mode === 'dark' ? isDark : !isDark;
                    return (
                        <button
                            key={mode}
                            type="button"
                            aria-pressed={active}
                            aria-label={mode === 'dark' ? t('darkTheme') : t('lightTheme')}
                            title={mode === 'dark' ? t('darkTheme') : t('lightTheme')}
                            onClick={() => setTheme(mode)}
                            className={twMerge(SEGMENT, 'w-8 cursor-pointer', active ? SEGMENT_ON : SEGMENT_OFF)}
                        >
                            <Icon
                                name={mode === 'dark' ? IconComponentsEnum.moon : IconComponentsEnum.sun}
                                size={ESize.xs}
                                color={active ? (mode === 'dark' ? 'text-white' : 'text-warning-300') : 'text-primary-100'}
                            />
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
