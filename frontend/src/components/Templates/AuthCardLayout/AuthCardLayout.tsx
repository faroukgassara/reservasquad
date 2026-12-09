'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import AuthStudentPanel from '@/components/Templates/AuthStudentPanel/AuthStudentPanel';

/** The card of the password and activation pages; students get their space's branding around it. */
export default function AuthCardLayout({
    isStudent,
    children,
}: Readonly<{ isStudent: boolean; children: ReactNode }>) {
    const t = useTranslations('espace.login');
    const tCommon = useTranslations('common');

    return (
        <div className={isStudent ? 'grid min-h-dvh laptop:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : 'min-h-dvh'}>
            {isStudent ? <AuthStudentPanel /> : null}
            <main className="relative flex min-h-dvh flex-col items-center justify-center bg-gray-25 p-4 transition-colors duration-200 sm:p-6">
                <div className="mb-3.5 flex w-full max-w-[420px] items-center justify-end gap-2">
                    <LanguageSwitcher menuPlacement="top" className="w-auto" />
                    <ThemeToggle />
                </div>

                <div className="w-full max-w-[420px] rounded-2xl border border-gray-100 bg-white p-6 shadow-[0_10px_30px_rgba(0,0,0,0.05)] transition-colors duration-200 sm:p-8">
                    <div className="mb-3 flex flex-col items-center gap-2">
                        <BrandLogo
                            alt={tCommon('brandLogoAlt')}
                            width={180}
                            height={42}
                            className="h-10 w-auto object-contain"
                            priority
                        />
                        {isStudent ? (
                            <span className="rounded-full bg-primary-25 px-3 py-1 text-xs font-semibold text-primary-600">
                                {t('panelTitle')}
                            </span>
                        ) : null}
                    </div>
                    {children}
                </div>
            </main>
        </div>
    );
}
