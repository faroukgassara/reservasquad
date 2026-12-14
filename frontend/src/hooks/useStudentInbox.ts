import { useNotificationInbox } from '@/hooks/useNotificationInbox';
import { fetchStudentNotifications, type StudentNotification } from '@/lib/student-notification-api';

export const STUDENT_INBOX_QUERY_KEY = ['espace-notifications'] as const;
const PAGE_SIZE = 20;

/** The student's notifications, shared by the bells and the pop-ups. */
export function useStudentInbox(open = false) {
    return useNotificationInbox<StudentNotification>({
        queryKey: STUDENT_INBOX_QUERY_KEY,
        fetchPage: (page) => fetchStudentNotifications(page, PAGE_SIZE),
        open,
        pollMs: 30_000,
        staleTime: 15_000,
    });
}
