import { io, type Socket } from 'socket.io-client';
import { forgetSession, sharedSession } from '@/lib/shared-session';

/** Waits before retrying after the server refused the connection: 2 s, 5 s, 15 s, then every 60 s. */
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 60_000];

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

let open: Socket | null = null;

/**
 * How often to ask for what the live connection already announces: rarely while it is up (a safety
 * net for what it does not send), often while it is down.
 */
export function pollEvery(liveMs: number, offlineMs: number): () => number {
    return () => (open?.connected ? liveMs : offlineMs);
}

/** A live connection for the signed-in user that keeps coming back; null when no server address is set. */
export function openNotificationSocket(): { socket: Socket; close: () => void } | null {
    const origin = socketOrigin();
    if (!origin) return null;

    const socket = io(origin, {
        // Asked again on every (re)connect: a till stays open for days, longer than an access
        // token lives (1 day). Reading the session refreshes an expired token, so a reconnect after a
        // backend restart or a network drop never presents a stale one.
        auth: (send) => {
            void sharedSession()
                .then((current) => send({ token: current?.accessToken ?? '' }))
                .catch(() => send({ token: '' }));
        },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 2_000,
        reconnectionDelayMax: 30_000,
    });

    open = socket;

    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let rejections = 0;
    const retryLater = () => {
        // Refused: never show the same token again.
        forgetSession();
        const delay = RETRY_DELAYS_MS[Math.min(rejections, RETRY_DELAYS_MS.length - 1)];
        rejections += 1;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => socket.connect(), delay);
    };

    socket.on('connect', () => {
        rejections = 0;
    });
    // The server refused us (e.g. it checked a token that had just expired). Socket.IO does
    // not retry after that by itself, which used to silence notifications until a reload.
    socket.on('disconnect', (reason) => {
        if (reason === 'io server disconnect') retryLater();
    });
    // Auth/handshake failures: schedule a manual retry with backoff.
    socket.on('connect_error', () => {
        if (!socket.active) retryLater();
    });

    return {
        socket,
        close: () => {
            clearTimeout(retryTimer);
            socket.disconnect();
        },
    };
}
