'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useToast } from '@/contexts/ToastContext';
import { EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { STUDENT_INBOX_QUERY_KEY, useStudentInbox } from '@/hooks/useStudentInbox';
import { usePathname, useRouter } from '@/i18n/navigation';
import { MESSAGES_QUERY_KEY } from '@/lib/message-api';
import { openNotificationSocket } from '@/lib/notification-socket';
import { markStudentNotificationRead, studentNotificationLink } from '@/lib/student-notification-api';

const DAY_MS = 24 * 60 * 60 * 1000;
const TOAST_MS = 8_000;
/** Someone back after a busy day gets the newest few; the bell has the rest. */
const MAX_TOASTS = 3;
const shownKey = (userId: string) => `espace-notified-until:${userId}`;

function readShownUntil(userId: string): number {
    try {
        return Number(localStorage.getItem(shownKey(userId))) || 0;
    } catch {
        return 0;
    }
}

/**
 * Pops up each new notification in the student space, with or without phone notifications:
 * at once while it is open, and on the next visit for what came meanwhile. Renders nothing.
 */
export default function EspaceNotificationListener() {
    const { data: session } = useSession();
    const userId = session?.user?.id;
    const queryClient = useQueryClient();
    const router = useRouter();
    const pathname = usePathname();
    const { openToast, closeToast } = useToast();
    const { items } = useStudentInbox();
    const shownUntil = useRef<{ userId: string; at: number } | null>(null);

    useEffect(() => {
        if (!userId) return undefined;
        const live = openNotificationSocket();
        if (!live) return undefined;
        const refresh = () => {
            void queryClient.invalidateQueries({ queryKey: STUDENT_INBOX_QUERY_KEY });
            void queryClient.invalidateQueries({ queryKey: MESSAGES_QUERY_KEY });
        };
        live.socket.on('notification:new', refresh);
        // Also after a gap, to pick up what was missed.
        live.socket.on('connect', refresh);
        return live.close;
    }, [userId, queryClient]);

    useEffect(() => {
        if (!userId || items.length === 0) return;
        if (shownUntil.current?.userId !== userId) {
            shownUntil.current = { userId, at: Math.max(readShownUntil(userId), Date.now() - DAY_MS) };
        }
        const { at } = shownUntil.current;
        const time = (item: { createdAt: string }) => new Date(item.createdAt).getTime();
        const fresh = items.filter((item) => !item.readAt && time(item) > at);
        if (fresh.length === 0) return;

        const newest = Math.max(...fresh.map(time));
        shownUntil.current = { userId, at: newest };
        try {
            localStorage.setItem(shownKey(userId), String(newest));
        } catch {
            // Storage unavailable: remembered until the page is reloaded.
        }

        fresh
            .slice(0, MAX_TOASTS)
            .reverse()
            .forEach((item) => {
                const link = studentNotificationLink(item);
                // Already reading that conversation: the message itself is on screen.
                if (link === pathname && document.visibilityState === 'visible') return;
                openToast(
                    item.title,
                    item.body,
                    {
                        type: EToastType.INFO,
                        icon: IconComponentsEnum.bell,
                        duration: TOAST_MS,
                        onClickToast: () => {
                            closeToast(item.id);
                            void markStudentNotificationRead(item.id)
                                .then(() => queryClient.invalidateQueries({ queryKey: STUDENT_INBOX_QUERY_KEY }))
                                .catch(() => undefined);
                            if (link) router.push(link);
                        },
                    },
                    item.id,
                );
            });
    }, [items, userId, pathname, openToast, closeToast, queryClient, router]);

    return null;
}
