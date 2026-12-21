import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export const FEEDBACK_CATEGORIES = ['WIFI', 'NOISE', 'AIR_CONDITIONING', 'CLEANLINESS', 'EQUIPMENT', 'OTHER'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** Places a student can point to; not the bookable rooms. */
export const FEEDBACK_LOCATIONS = ['SALLE_1', 'SALLE_2', 'SALLE_3', 'BIBLIOTHEQUE', 'BUVETTE', 'OPEN_SPACE'] as const;
export type FeedbackLocation = (typeof FEEDBACK_LOCATIONS)[number];

/** Same limit as the backend (feedback.rules.ts). */
export const FEEDBACK_MESSAGE_MAX = 1000;

export interface MyFeedback {
    id: string;
    category: FeedbackCategory;
    message: string | null;
    anonymous: boolean;
    status: FeedbackStatus;
    staffReply: string | null;
    resolvedAt: string | null;
    createdAt: string;
    updatedAt: string;
    location: FeedbackLocation | null;
}

export interface AdminFeedback {
    id: string;
    category: FeedbackCategory;
    message: string | null;
    location: FeedbackLocation | null;
    anonymous: boolean;
    /** Null only when the student's account was deleted. */
    sender: { name: string; email: string } | null;
    status: FeedbackStatus;
    staffReply: string | null;
    handledBy: string | null;
    resolvedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface AdminFeedbackPage {
    data: AdminFeedback[];
    meta: { total: number; page: number; perPage: number; counts: Record<FeedbackStatus, number> };
}

/** Carries the HTTP status so the UI can explain a duplicate (409) or too many reports (429). */
export class FeedbackRequestError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
    }
}

function errorFrom(res: { status: number; data: unknown }, fallback: string) {
    const data = res.data as { error?: string; message?: string } | undefined;
    return new FeedbackRequestError(data?.error || data?.message || fallback, res.status);
}

const isOk = (status: number) => status === HttpStatus.SuccessOK || status === HttpStatus.SuccessCreated;

export async function fetchMyFeedback(): Promise<{ items: MyFeedback[] }> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/student/feedback', headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load your reports');
    return (res.data as { data: { items: MyFeedback[] } }).data;
}

export async function createFeedback(body: {
    category: FeedbackCategory;
    message?: string;
    location?: FeedbackLocation;
    /** Confidential: the admin sees the sender, notifications don't. */
    anonymous?: boolean;
}): Promise<MyFeedback> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/feedback', body, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not send your report');
    return (res.data as { data: MyFeedback }).data;
}

export async function fetchAdminFeedback(params: {
    status?: FeedbackStatus;
    category?: FeedbackCategory;
    page?: number;
    perPage?: number;
}): Promise<AdminFeedbackPage> {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.category) query.set('category', params.category);
    query.set('page', String(params.page ?? 1));
    query.set('perPage', String(params.perPage ?? 20));
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/feedback?${query.toString()}`, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load reports');
    return (res.data as { data: AdminFeedbackPage }).data;
}

export async function updateAdminFeedback(
    id: string,
    body: { status?: FeedbackStatus; staffReply?: string },
): Promise<AdminFeedback> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.patch(`/api/feedback/${id}`, body, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not update the report');
    return (res.data as { data: AdminFeedback }).data;
}
