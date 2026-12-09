'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

/** The one header of every page opened from another: a back arrow, then the page's title (its h1). */
export default function EspacePageHeader({
    title,
    subtitle,
    backHref = Routes.Espace.index,
    actions,
    className,
}: Readonly<{
    title: string;
    subtitle?: string;
    backHref?: string;
    actions?: ReactNode;
    className?: string;
}>) {
    const t = useTranslations('common');

    return (
        <div className={twMerge('flex items-start gap-2', className)}>
            <Link
                href={backHref}
                aria-label={t('back')}
                title={t('back')}
                className="-ms-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-primary-500"
            >
                <Icon name={IconComponentsEnum.arrowLeft} size={ESize.md} color="text-gray-700" className="rtl:rotate-180" />
            </Link>
            <div className="min-w-0 flex-1 pt-1.5">
                <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="block break-words">
                    {title}
                </Label>
                {subtitle ? (
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                        {subtitle}
                    </Label>
                ) : null}
            </div>
            {actions}
        </div>
    );
}
