'use client';

import { useTranslations } from 'next-intl';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize } from '@/Enum/Enum';

/**
 * Over a list whose next page, search or filter is loading while the old rows are still shown.
 * Put it inside a `relative` container. It fades in late, so a quick answer does not flash.
 */
export default function RefreshOverlay() {
    const t = useTranslations('common');
    return (
        <div
            role="status"
            className="absolute inset-0 z-20 flex justify-center rounded-2xl bg-white/60 pt-16 opacity-100 transition-opacity delay-150 duration-150 starting:opacity-0"
        >
            <Spinner color="text-primary-500" size={ESize.lg} />
            <span className="sr-only">{t('loading')}</span>
        </div>
    );
}
