'use client';

import { useEffect } from 'react';
import { getSession, useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { useToast } from '@/contexts/ToastContext';
import { EToastType } from '@/Enum/Enum';
import { useNotificationText } from '@/hooks/useNotificationText';
import { fetchNotifications, type AppNotification } from '@/lib/notification-api';

const STAFF_ROLES = new Set(['ADMIN', 'USER']);
const RESERVATION_QUERY_KEYS = ['reservations', 'calendar', 'today-snapshot', 'unpaid-summary', 'professor-reservations'];
const POS_PAYABLE_QUERY_KEYS = [
    ['invoices', 'payable'],
    ['subscriptions', 'payable'],
    ['sale-orders', 'payable'],
] as const;

function socketOrigin(): string | null {
    const raw = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL;
    if (!raw) return null;
    try {
        // A path in the URL would be read as a Socket.IO namespace, so only the origin is kept.
        return new URL(raw).origin;
    } catch {
        return null;
    }
}

/** How often unseen notifications are looked for, in case the socket missed one. */
const CATCH_UP_MS = 15_000;

/** Waits before retrying after the server refused the connection: 2 s, 5 s, 15 s, then every 60 s. */
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 60_000];

/** Keeps a Socket.IO connection open for staff and surfaces new notifications as toasts. Renders nothing. */
export default function NotificationListener() {
    const { data: session } = useSession();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const toText = useNotificationText();

    const signedIn = Boolean((session as { accessToken?: string } | null)?.accessToken);
    const isStaff = STAFF_ROLES.has(session?.user?.role ?? '');

    useEffect(() => {
        const origin = socketOrigin();
        if (!signedIn || !isStaff || !origin) return;

        const refreshPosData = () => {
            void queryClient.invalidateQueries({ queryKey: ['notifications'] });
            for (const key of RESERVATION_QUERY_KEYS) {
                void queryClient.invalidateQueries({ queryKey: [key] });
            }
            for (const key of POS_PAYABLE_QUERY_KEYS) {
                void queryClient.invalidateQueries({ queryKey: [...key] });
            }
        };

        const socket: Socket = io(origin, {
            // Asked again on every (re)connect: a till stays open for days, longer than an access
            // token lives (1 day). getSession() refreshes an expired token, so a reconnect after a
            // backend restart or a network drop never presents a stale one.
            auth: (send) => {
                void getSession()
                    .then((current) => {
                        send({ token: (current as { accessToken?: string } | null)?.accessToken ?? '' });
                    })
                    .catch(() => send({ token: '' }));
            },
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 2_000,
            reconnectionDelayMax: 30_000,
        });

        let retryTimer: ReturnType<typeof setTimeout> | undefined;
        let rejections = 0;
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
            rejections = 0;
            // Back after a gap: pick up whatever was notified meanwhile (the bell list and badges).
            if (connectedBefore) {
                refreshPosData();
                void catchUp();
            }
            connectedBefore = true;
        });

        socket.on('disconnect', (reason) => {
            // The server refused us (e.g. it checked a token that had just expired). Socket.IO does
            // not retry after that by itself, which used to silence notifications until a reload.
            if (reason !== 'io server disconnect') return;
            const delay = RETRY_DELAYS_MS[Math.min(rejections, RETRY_DELAYS_MS.length - 1)];
            rejections += 1;
            retryTimer = setTimeout(() => socket.connect(), delay);
        });

        socket.on('connect_error', () => {
            // Auth/handshake failures: schedule a manual retry with backoff.
            if (socket.active) return;
            const delay = RETRY_DELAYS_MS[Math.min(rejections, RETRY_DELAYS_MS.length - 1)];
            rejections += 1;
            clearTimeout(retryTimer);
            retryTimer = setTimeout(() => socket.connect(), delay);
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
            clearTimeout(retryTimer);
            clearInterval(catchUpTimer);
            document.removeEventListener('visibilitychange', onVisible);
            socket.disconnect();
        };
    }, [signedIn, isStaff, openToast, queryClient, toText]);

    return null;
}
