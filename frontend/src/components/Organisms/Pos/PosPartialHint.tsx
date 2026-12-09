'use client';

import { useTranslations } from 'next-intl';
import Label from '@/components/Primitives/Label/Label';
import { EVariantLabel } from '@/Enum/Enum';

/** Says so when a list is cut: "30 of 212, search to find the others". */
export default function PosPartialHint({ shown, total }: Readonly<{ shown: number; total?: number }>) {
    const t = useTranslations('pos.documents');
    if (!total || total <= shown) return null;
    return (
        <Label as="p" variant={EVariantLabel.caption} color="text-gray-600" className="py-1 text-center">
            {t('partialList', { shown, total })}
        </Label>
    );
}
