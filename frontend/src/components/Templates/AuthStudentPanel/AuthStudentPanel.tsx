'use client';

import { useTranslations } from 'next-intl';
import Label from '@/components/Primitives/Label/Label';
import { EVariantLabel } from '@/Enum/Enum';

/** The student-space side panel of the sign-in and password pages (laptop and up). */
export default function AuthStudentPanel() {
    const t = useTranslations('espace.login');

    return (
        <aside className="relative hidden flex-col justify-end gap-10 overflow-hidden bg-primary-700 px-12 pb-14 pt-24 laptop:flex xl:px-16">
            <span aria-hidden className="ds-bookmark absolute start-12 top-0 h-16 w-6 bg-accent-500 xl:start-16" />
            <Label as="p" variant={EVariantLabel.h2} color="text-white" className="block max-w-md">
                {t('panelTitle')}
            </Label>
            <ul className="flex max-w-md flex-col">
                {(['panelQr', 'panelPoints', 'panelMembership'] as const).map((key) => (
                    <li key={key} className="border-t border-primary-500 py-3.5">
                        <Label as="span" variant={EVariantLabel.h6} color="text-primary-100">
                            {t(key)}
                        </Label>
                    </li>
                ))}
            </ul>
        </aside>
    );
}
