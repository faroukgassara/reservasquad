import { useSession } from 'next-auth/react';
import { useNotificationInbox } from '@/hooks/useNotificationInbox';
import { fetchNotifications, type AppNotification } from '@/lib/notification-api';

export const STAFF_INBOX_QUERY_KEY = ['notifications'] as const;
const STAFF_ROLES = new Set(['ADMIN', 'USER']);
const PAGE_SIZE = 20;

/** The team's notifications, shared by the bell and the pop-ups: one check serves both. */
export function useStaffInbox(open = false) {
    const { data: session } = useSession();
    const isStaff = STAFF_ROLES.has(session?.user?.role ?? '');
    const inbox = useNotificationInbox<AppNotification>({
        queryKey: STAFF_INBOX_QUERY_KEY,
        fetchPage: (page) => fetchNotifications(page, PAGE_SIZE),
        open,
        enabled: isStaff,
        pollMs: 20_000,
    });
    return { ...inbox, isStaff };
}
