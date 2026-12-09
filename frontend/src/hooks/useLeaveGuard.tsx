'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDiscardGuard } from '@/hooks/useDiscardGuard';

/**
 * useDiscardGuard for a page: also asks before a link (menu, top bar, section list) leads to another
 * page. Links that stay on the same page, such as ?tab= switches, keep the work and are let through.
 */
export function useLeaveGuard(isDirty: boolean) {
    const router = useRouter();
    const { guard, dialog } = useDiscardGuard(isDirty);

    useEffect(() => {
        if (!isDirty) return;
        const onClick = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0) return;
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
            if (!anchor || (anchor.target && anchor.target !== '_self')) return;
            const url = new URL(anchor.href, window.location.href);
            if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
            // Capture phase on the document runs before the router's own click handler.
            event.preventDefault();
            event.stopPropagation();
            guard(() => router.push(`${url.pathname}${url.search}${url.hash}`));
        };
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, [isDirty, guard, router]);

    return { guard, dialog };
}
