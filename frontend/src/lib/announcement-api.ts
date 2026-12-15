import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

/** Same limits and pages as the backend (announcement.rules.ts). */
export const ANNOUNCEMENT_TITLE_MAX = 60;
export const ANNOUNCEMENT_BODY_MAX = 180;
export const ANNOUNCEMENT_PAGES = ['HOME', 'CLASSEMENT', 'BUVETTE', 'GAMES', 'PARRAINAGE', 'SIGNALER', 'PROFIL'] as const;
export type AnnouncementPage = (typeof ANNOUNCEMENT_PAGES)[number];
export type AnnouncementAudience = 'ALL' | 'SELECTED';
export type AnnouncementStatus = 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELLED';

/** Thrown when the server has no VAPID keys (503): the page explains it. */
export const PUSH_NOT_CONFIGURED = 'PUSH_NOT_CONFIGURED';

export interface Announcement {
    id: string;
    title: string;
    body: string;
    url: string;
    audience: AnnouncementAudience;
    status: AnnouncementStatus;
    /** Planned send time (scheduled ones). */
    scheduledAt: string | null;
    sentAt: string | null;
    /** Sent: clients it was sent to. Scheduled: estimate when it was planned. */
    targetCount: number;
    clientsReached: number;
    devicesSent: number;
    devicesFailed: number;
    createdBy: string;
    createdAt: string;
}

export interface AnnouncementHistoryPage {
    data: Announcement[];
    meta: { total: number; page: number; perPage: number };
}

export interface AnnouncementClient {
    id: string;
    name: string;
    phone: string | null;
    devices: number;
}

export interface AnnouncementAudienceResult {
    totals: { clients: number; devices: number };
    clients: AnnouncementClient[];
}

export interface AnnouncementReach {
    clients: number;
    devices: number;
}

export interface PushSendResult {
    devices: number;
    sent: number;
    removed: number;
    failed: number;
}

export interface AnnouncementText {
    title: string;
    body: string;
    page: AnnouncementPage;
}

export interface AnnouncementTarget {
    audience: AnnouncementAudience;
    clientIds?: string[];
}

const isOk = (status: number) => status === HttpStatus.SuccessOK || status === HttpStatus.SuccessCreated;

function errorFrom(res: { status: number; data: unknown }, fallback: string): Error {
    if (res.status === 503) return new ApiError(PUSH_NOT_CONFIGURED, res.status);
    const data = res.data as { error?: string; message?: string | string[] } | undefined;
    const message = Array.isArray(data?.message) ? data.message.join(' · ') : data?.message;
    return new ApiError(data?.error || message || fallback, res.status);
}

function unwrap<T>(res: { data: unknown }): T {
    return (res.data as { data: T }).data;
}

export async function fetchAnnouncements(page: number): Promise<AnnouncementHistoryPage> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/announcements?page=${page}&perPage=20`, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load the announcements');
    return unwrap<AnnouncementHistoryPage>(res);
}

export async function fetchAnnouncementAudience(search: string): Promise<AnnouncementAudienceResult> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await api.get(`/api/announcements/audience${query}`, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load the clients');
    return unwrap<AnnouncementAudienceResult>(res);
}

export async function fetchAnnouncementReach(target: AnnouncementTarget): Promise<AnnouncementReach> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/announcements/reach', target, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not count the recipients');
    return unwrap<AnnouncementReach>(res);
}

export async function sendAnnouncementTest(text: AnnouncementText): Promise<PushSendResult> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/announcements/test', text, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not send the test');
    return unwrap<PushSendResult>(res);
}

/** scheduledFor: Tunis date and time "YYYY-MM-DDTHH:mm"; omit to send now. */
export async function sendAnnouncement(
    input: AnnouncementText & AnnouncementTarget & { scheduledFor?: string },
): Promise<Announcement> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/announcements', input, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not send the announcement');
    return unwrap<Announcement>(res);
}

export async function fetchScheduledAnnouncements(): Promise<Announcement[]> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/announcements/scheduled', headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load the planned announcements');
    return unwrap<Announcement[]>(res);
}

export async function cancelAnnouncement(id: string): Promise<Announcement> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/announcements/${encodeURIComponent(id)}/cancel`, {}, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not cancel the announcement');
    return unwrap<Announcement>(res);
}
