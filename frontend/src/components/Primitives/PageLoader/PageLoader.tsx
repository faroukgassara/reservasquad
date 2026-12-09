'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { createPortal } from 'react-dom';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize } from '@/Enum/Enum';

const subscribe = () => () => {};

/** A loader over the whole page, for when what is on screen is about to be replaced. */
export default function PageLoader() {
    const t = useTranslations('common');
    // False on the server and while hydrating, so both render the same thing.
    const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
    if (!inBrowser) return null;
    // On the body, so no transformed ancestor can shrink it to part of the page.
    return createPortal(
        <div role="status" className="fixed inset-0 z-[100] flex items-center justify-center bg-white/60">
            <Spinner size={ESize.xl} color="text-primary-500" />
            <span className="sr-only">{t('loading')}</span>
        </div>,
        document.body,
    );
}
