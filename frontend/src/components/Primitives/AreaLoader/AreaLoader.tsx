'use client';

import { useTranslations } from 'next-intl';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize } from '@/Enum/Enum';

/**
 * A loader over the page content, for when what is on screen is about to be replaced.
 * Put it first inside a `relative` container: the top bar and the menu stay usable.
 */
export default function AreaLoader() {
    const t = useTranslations('common');
    return (
        <div role="status" className="absolute inset-0 z-30 flex items-start justify-center rounded-2xl bg-white/60 pt-[30vh]">
            <Spinner size={ESize.xl} color="text-primary-500" />
            <span className="sr-only">{t('loading')}</span>
        </div>
    );
}
