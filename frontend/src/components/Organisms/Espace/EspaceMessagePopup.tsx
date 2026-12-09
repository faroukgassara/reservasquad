'use client';

import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import MessageCard from '@/components/Organisms/Messages/MessageCard';
import { useDialog } from '@/hooks/useDialog';
import { fetchActiveMessages } from '@/lib/in-app-message-api';

const SNOOZE_PREFIX = 'espace-message-snooze-';
/** "Fermer" is remembered while the app stays open. */
const CLOSED_KEY = 'espace-message-closed';
/** "Ne plus afficher" hides a message on this phone for a week; it comes back if still live. */
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_MS = 5 * 60 * 1000;

function snoozedUntil(id: string): number {
    try {
        return Number(localStorage.getItem(SNOOZE_PREFIX + id)) || 0;
    } catch {
        return 0;
    }
}

function readClosed(): string[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored: unknown = JSON.parse(sessionStorage.getItem(CLOSED_KEY) ?? '[]');
        return Array.isArray(stored) ? (stored as string[]) : [];
    } catch {
        return [];
    }
}

/**
 * Admin "Messages" shown as a pop-up on every page of the student space. ✕ / Fermer closes it
 * for this visit; "Ne plus afficher" snoozes it for 7 days on this phone. Newest first.
 */
export default function EspaceMessagePopup() {
    const t = useTranslations('espace.messagePopup');
    const { data: session, status } = useSession();
    const isStudent = status === 'authenticated' && session?.user?.role === 'STUDENT';

    // Nothing renders until the messages load (client only), so reading storage here is safe.
    const [closed, setClosed] = useState<string[]>(readClosed);
    const { data: messages, dataUpdatedAt } = useQuery({
        queryKey: ['espace-active-messages'],
        queryFn: fetchActiveMessages,
        enabled: isStudent,
        refetchInterval: REFRESH_MS,
        refetchOnWindowFocus: true,
        staleTime: 60_000,
    });

    // Snoozes are compared with the last refresh time (every 5 min), not the live clock: renders stay pure.
    const current =
        (messages ?? []).find((m) => !closed.includes(m.id) && snoozedUntil(m.id) <= dataUpdatedAt) ?? null;

    const close = useCallback(() => {
        if (!current) return;
        const next = [...closed, current.id];
        try {
            sessionStorage.setItem(CLOSED_KEY, JSON.stringify(next));
        } catch {
            // Storage unavailable: closed until the page reloads.
        }
        setClosed(next);
    }, [current, closed]);

    const snooze = () => {
        if (!current) return;
        try {
            localStorage.setItem(SNOOZE_PREFIX + current.id, String(Date.now() + SNOOZE_MS));
        } catch {
            // Storage unavailable: at least close it for this visit.
        }
        // Closing re-renders, and the snooze (now in the future) keeps it hidden on the next pages.
        close();
    };

    const dialogRef = useDialog(close);

    if (!current || typeof document === 'undefined') return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[65] flex items-end justify-center bg-[#000]/40 p-0 tablet:items-center tablet:p-6"
            onClick={close}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={`espace-message-${current.id}`}
                className="flex w-full justify-center [&>div]:max-w-lg [&>div]:rounded-b-none tablet:[&>div]:rounded-b-3xl"
                onClick={(event) => event.stopPropagation()}
            >
                <MessageCard
                    title={current.title}
                    html={current.body}
                    titleId={`espace-message-${current.id}`}
                    actions={
                        <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-end">
                            <button
                                type="button"
                                id="espace-message-snooze"
                                onClick={snooze}
                                className="min-h-11 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100"
                            >
                                {t('dontShowAgain')}
                            </button>
                            <button
                                type="button"
                                id="espace-message-close"
                                onClick={close}
                                className="ds-btn cursor-pointer rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-semibold text-[#fff] hover:bg-primary-600"
                            >
                                {t('close')}
                            </button>
                        </div>
                    }
                />
            </div>
        </div>,
        document.body,
    );
}
