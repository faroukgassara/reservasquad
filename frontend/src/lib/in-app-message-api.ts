import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

/** Same limits as the backend (in-app-message.rules.ts). */
export const IN_APP_TITLE_MAX = 80;
export const IN_APP_DEFAULT_DAYS = 14;
export const IN_APP_MAX_DAYS = 180;

export type MessageTab = 'LIVE' | 'SCHEDULED' | 'ENDED';
export type MessageAudience = 'ALL' | 'SELECTED';

export interface InAppMessage {
    id: string;
    title: string;
    /** Sanitized HTML. */
    body: string;
    audience: MessageAudience;
    targetCount: number;
    startsAt: string;
    endsAt: string;
    withdrawnAt: string | null;
    state: MessageTab | 'SCHEDULED';
    createdBy: string;
    createdAt: string;
}

export interface InAppMessagePage {
    data: InAppMessage[];
    meta: { total: number; page: number; perPage: number; counts: Record<MessageTab, number> };
}

export interface MessageClient {
    id: string;
    name: string;
    phone: string | null;
}

export interface MessageAudienceResult {
    totals: { clients: number };
    clients: MessageClient[];
}

/** What the student app shows. */
export interface ActiveMessage {
    id: string;
    title: string;
    body: string;
    startsAt: string;
}

const isOk = (status: number) => status === HttpStatus.SuccessOK || status === HttpStatus.SuccessCreated;

function errorFrom(res: { status: number; data: unknown }, fallback: string): Error {
    const data = res.data as { error?: string; message?: string | string[] } | undefined;
    const message = Array.isArray(data?.message) ? data.message.join(' · ') : data?.message;
    return new ApiError(data?.error || message || fallback, res.status);
}

const unwrap = <T,>(res: { data: unknown }): T => (res.data as { data: T }).data;

export async function fetchInAppMessages(tab: MessageTab, page: number): Promise<InAppMessagePage> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/in-app-messages?tab=${tab}&page=${page}&perPage=20`, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load the messages');
    return unwrap<InAppMessagePage>(res);
}

export async function fetchMessageAudience(search: string): Promise<MessageAudienceResult> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await api.get(`/api/in-app-messages/audience${query}`, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load the students');
    return unwrap<MessageAudienceResult>(res);
}

/** startsFor / endsFor: Tunis date and time "YYYY-MM-DDTHH:mm"; no startsFor = publish now. */
export async function createInAppMessage(input: {
    title: string;
    body: string;
    audience: MessageAudience;
    clientIds?: string[];
    startsFor?: string;
    endsFor: string;
}): Promise<InAppMessage> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/in-app-messages', input, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not publish the message');
    return unwrap<InAppMessage>(res);
}

export async function withdrawInAppMessage(id: string): Promise<InAppMessage> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/in-app-messages/${encodeURIComponent(id)}/withdraw`, {}, headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not remove the message');
    return unwrap<InAppMessage>(res);
}

/** Student app: live messages for the signed-in student (via the student proxy). */
export async function fetchActiveMessages(): Promise<ActiveMessage[]> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/student/messages/active', headers);
    if (!isOk(res.status)) throw errorFrom(res, 'Could not load messages');
    return unwrap<ActiveMessage[]>(res);
}
