'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/contexts/ToastContext';
import { EToastType } from '@/Enum/Enum';
import { useNotificationText } from '@/hooks/useNotificationText';
import { fetchNotifications, type AppNotification } from '@/lib/notification-api';
import { openNotificationSocket } from '@/lib/notification-socket';

const STAFF_ROLES = new Set(['ADMIN', 'USER']);
const RESERVATION_QUERY_KEYS = ['reservations', 'calendar', 'today-snapshot', 'unpaid-summary', 'professor-reservations'];
const POS_PAYABLE_QUERY_KEYS = [
    ['invoices', 'payable'],
    ['subscriptions', 'payable'],
    ['sale-orders', 'payable'],
] as const;

/** How often unseen notifications are looked for, in case the socket missed one. */
const CATCH_UP_MS = 15_000;

/** Keeps a Socket.IO connection open for staff and surfaces new notifications as toasts. Renders nothing. */
export default function NotificationListener() {
    const { data: session } = useSession();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const toText = useNotificationText();

    const signedIn = Boolean((session as { accessToken?: string } | null)?.accessToken);
    const isStaff = STAFF_ROLES.has(session?.user?.role ?? '');

    useEffect(() => {
        if (!signedIn || !isStaff) return;
        const live = openNotificationSocket();
        if (!live) return;
        const { socket } = live;

        const refreshPosData = () => {
            void queryClient.invalidateQueries({ queryKey: ['notifications'] });
            for (const key of RESERVATION_QUERY_KEYS) {
                void queryClient.invalidateQueries({ queryKey: [key] });
            }
            for (const key of POS_PAYABLE_QUERY_KEYS) {
                void queryClient.invalidateQueries({ queryKey: [...key] });
            }
        };

        let connectedBefore = false;
        const seenToastIds = new Set<string>();
        const mountedAt = Date.now();

        const toast = (notification: AppNotification) => {
            if (seenToastIds.has(notification.id)) return;
            seenToastIds.add(notification.id);
            const { title, body } = toText(notification);
            openToast(title, body, { type: EToastType.INFO, duration: false }, notification.id);
        };

        // The socket can miss a push (sleep, network drop, a restart). The notification is stored
        // either way, so look for unread ones that arrived since this page opened and ring for them.
        const catchUp = async () => {
            try {
                const { data } = await fetchNotifications(1, 10);
                data
                    .filter((item) => !item.readAt && new Date(item.createdAt).getTime() >= mountedAt - 5_000)
                    .reverse()
                    .forEach(toast);
            } catch {
                // The next round tries again.
            }
        };
        const catchUpTimer = setInterval(() => {
            if (document.visibilityState === 'visible') void catchUp();
        }, CATCH_UP_MS);

        socket.on('connect', () => {
            // Back after a gap: pick up whatever was notified meanwhile (the bell list and badges).
            if (connectedBefore) {
                refreshPosData();
                void catchUp();
            }
            connectedBefore = true;
        });

        socket.on('notification:new', (notification: AppNotification) => {
            refreshPosData();
            toast(notification);
        });

        // Fired to the whole staff room after notifies — keeps the badge fresh if the per-user
        // toast event was missed (e.g. tab briefly offline on the same Nest instance).
        socket.on('notification:refresh', () => {
            refreshPosData();
            void catchUp();
        });

        const onVisible = () => {
            if (document.visibilityState !== 'visible') return;
            refreshPosData();
            void catchUp();
        };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            clearInterval(catchUpTimer);
            document.removeEventListener('visibilitychange', onVisible);
            live.close();
        };
    }, [signedIn, isStaff, openToast, queryClient, toText]);

    return null;
}
