'use client';

import { useEffect } from 'react';
import { initPwa } from '@/lib/pwa';

/** Registers the service worker and listens for the install prompt on every page of the app. */
export default function PwaInit() {
    useEffect(() => {
        initPwa();
    }, []);
    return null;
}
