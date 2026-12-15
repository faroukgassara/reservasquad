import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export type NotificationType =
    | 'PROFESSOR_RESERVATION_CREATED'
    | 'STUDENT_PASS_APPLIED'
    | 'STUDENT_BUVETTE_ORDER'
    | 'STUDENT_REWARD_REDEEMED'
    | 'STUDENT_FEEDBACK_SUBMITTED'
    | 'STUDENT_ROOM_BOOKED'
    | 'STUDENT_STORY_REPORTED';

export interface AppNotification {
    id: string;
    type: NotificationType;
    title: string;
    body: string | null;
    data: {
        reservationId?: string;
        professorId?: string;
        professorName?: string;
        roomName?: string;
        startAt?: string;
        endAt?: string;
        price?: number;
        /** Student rooms: the student cancelled the booking. */
        cancelled?: boolean;
        /** Reported story: already hidden from students. */
        hidden?: boolean;
        subscriptionId?: string;
        saleOrderId?: string;
        number?: number;
        productName?: string;
        clientId?: string;
        clientName?: string | null;
        total?: number;
        /** Student reports: never carries the sender when anonymous. */
        feedbackId?: string;
        category?: string;
        location?: string | null;
        anonymous?: boolean;
        /** The words of a complaint; only `true` when the report is about a private message. */
        message?: string | true | null;
        itemCount?: number;
        kind?: 'pass' | 'buvette' | 'presence-pass' | 'presence-buvette' | 'wheel-pass' | 'wheel-buvette' | string;
        pointsCost?: number;
        /** Presence claims: the tier the student reached (e.g. "Série 3 jours"). */
        label?: string;
    } | null;
    readAt: string | null;
    createdAt: string;
}

export interface NotificationList {
    data: AppNotification[];
    meta: { total: number; page: number; perPage: number; unread: number };
}

export async function fetchNotifications(page = 1, perPage = 20): Promise<NotificationList> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    const res = await api.get(`/api/notifications?${sp}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to load notifications', res.status);
    return (res.data as { data: NotificationList }).data;
}

export async function markNotificationRead(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/notifications/${id}/read`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update notification', res.status);
}

export async function markAllNotificationsRead(): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/notifications/read-all', {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update notifications', res.status);
}
