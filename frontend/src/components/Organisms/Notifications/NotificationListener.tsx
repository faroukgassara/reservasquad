'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/contexts/ToastContext';
import { EToastType } from '@/Enum/Enum';
import VisitRequestAlert from '@/components/Organisms/Notifications/VisitRequestAlert';
import { useNotificationText } from '@/hooks/useNotificationText';
import { STAFF_INBOX_QUERY_KEY, useStaffInbox } from '@/hooks/useStaffInbox';
import type { AppNotification } from '@/lib/notification-api';
import { openNotificationSocket } from '@/lib/notification-socket';

const RESERVATION_QUERY_KEYS = ['reservations', 'calendar', 'today-snapshot', 'unpaid-summary', 'professor-reservations'];
const POS_PAYABLE_QUERY_KEYS = [
    ['invoices', 'payable'],
    ['subscriptions', 'payable'],
    ['sale-orders', 'payable'],
] as const;

/** Keeps a Socket.IO connection open for staff and surfaces new notifications as toasts. Shows nothing itself. */
export default function NotificationListener() {
    const { data: session } = useSession();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const toText = useNotificationText();

    const signedIn = Boolean((session as { accessToken?: string } | null)?.accessToken);
    const { isStaff, items } = useStaffInbox();
    const [mountedAt] = useState(() => Date.now());
    const [seenToastIds] = useState(() => new Set<string>());

    const toast = useCallback(
        (notification: AppNotification) => {
            if (seenToastIds.has(notification.id)) return;
            seenToastIds.add(notification.id);
            const { title, body } = toText(notification);
            openToast(title, body, { type: EToastType.INFO, duration: false }, notification.id);
        },
        [openToast, toText, seenToastIds],
    );

    // The socket can miss a push (sleep, network drop, a restart). The notification is stored
    // either way, so ring for the unread ones in the bell's list that arrived since this page opened.
    useEffect(() => {
        items
            .filter((item) => !item.readAt && new Date(item.createdAt).getTime() >= mountedAt - 5_000)
            .reverse()
            .forEach(toast);
    }, [items, mountedAt, toast]);

    useEffect(() => {
        if (!signedIn || !isStaff) return;
        const live = openNotificationSocket();
        if (!live) return;
        const { socket } = live;

        const refreshPosData = () => {
            void queryClient.invalidateQueries({ queryKey: STAFF_INBOX_QUERY_KEY });
            for (const key of RESERVATION_QUERY_KEYS) {
                void queryClient.invalidateQueries({ queryKey: [key] });
            }
            for (const key of POS_PAYABLE_QUERY_KEYS) {
                void queryClient.invalidateQueries({ queryKey: [...key] });
            }
        };

        let connectedBefore = false;

        socket.on('connect', () => {
            // Back after a gap: pick up whatever was notified meanwhile (the bell list and badges).
            if (connectedBefore) refreshPosData();
            connectedBefore = true;
        });

        socket.on('notification:new', (notification: AppNotification) => {
            refreshPosData();
            toast(notification);
        });

        // Fired to the whole staff room after notifies — keeps the badge fresh if the per-user
        // toast event was missed (e.g. tab briefly offline on the same Nest instance).
        socket.on('notification:refresh', refreshPosData);

        const onVisible = () => {
            if (document.visibilityState === 'visible') refreshPosData();
        };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            live.close();
        };
    }, [signedIn, isStaff, queryClient, toast]);

    return <VisitRequestAlert />;
}
