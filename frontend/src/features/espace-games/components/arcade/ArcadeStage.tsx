'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDialog } from '@/hooks/useDialog';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';

/** The whole screen for one game, over the pages and their messages. Escape leaves, like the cross. */
export function ArcadeStage({
    title,
    ground,
    onLeave,
    children,
}: Readonly<{
    title: string;
    ground: string;
    onLeave: () => void;
    children: ReactNode;
}>) {
    const dialogRef = useDialog(onLeave);
    useLockBodyScroll();

    return createPortal(
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            style={{ background: ground }}
            className="fixed inset-0 z-[66] touch-none select-none overflow-hidden text-[#fff] outline-none [-webkit-tap-highlight-color:transparent]"
        >
            {children}
        </div>,
        document.body,
    );
}

export const isOnButton = (event: Event) => event.target instanceof Element && event.target.closest('button') !== null;

/**
 * The ref of a ground that is played with the finger. After a quick swipe Chrome glides on, even where nothing
 * scrolls, and ignores the next press. Not onTouchMove: React's own listener cannot stop it.
 */
export function holdSwipes(ground: HTMLElement | null) {
    const hold = (event: TouchEvent) => {
        if (!isOnButton(event)) event.preventDefault();
    };
    ground?.addEventListener('touchmove', hold, { passive: false });
    return () => ground?.removeEventListener('touchmove', hold);
}

/** The middle column of a game, clear of the notch and of the bar at the bottom of the phone. */
export const STAGE_COLUMN =
    'relative mx-auto flex h-full max-w-[480px] flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]';
