import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export type StudentNotificationType =
    | 'STUDENT_POINTS_EARNED'
    | 'STUDENT_REFERRAL_REWARD'
    | 'STUDENT_FEEDBACK_UPDATE'
    | 'STUDENT_REWARD_READY'
    | 'STUDENT_DEMI_JOUR_END'
    | 'STUDENT_ANNOUNCEMENT'
    | 'STUDENT_PASS_ENDING'
    | 'STUDENT_ORDER_READY'
    | 'STUDENT_ROOM_CHANGED';

export interface StudentNotification {
    id: string;
    type: StudentNotificationType;
    title: string;
    body: string | null;
    data: {
        url?: string | null;
        tag?: string | null;
    } | null;
    readAt: string | null;
    createdAt: string;
}

/** The page a notification opens; only the student space's own pages. */
export function studentNotificationLink(notification: StudentNotification): string | null {
    const url = notification.data?.url;
    return typeof url === 'string' && url.startsWith('/espace') ? url : null;
}

export interface StudentNotificationList {
    data: StudentNotification[];
    meta: { total: number; page: number; perPage: number; unread: number };
}

export async function fetchStudentNotifications(page = 1, perPage = 20): Promise<StudentNotificationList> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    const res = await api.get(`/api/student/notifications?${sp}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to load notifications', res.status);
    return (res.data as { data: StudentNotificationList }).data;
}

export async function markStudentNotificationRead(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/student/notifications/${id}/read`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update notification', res.status);
}

export async function markAllStudentNotificationsRead(): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/notifications/read-all', {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update notifications', res.status);
}
