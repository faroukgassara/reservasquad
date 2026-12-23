import { CommonFunction } from '@/common/Function/Function';
import { Api } from '@/common/StandardApi/api';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';
import { ApiError } from '@/lib/api-error';
import type { VisitMoment, VisitProfile } from '@/lib/visit';

const api = new Api();

export const VISIT_STATUSES = ['NEW', 'CONTACTED', 'CAME', 'LOST'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

/** How a visitor heard about Biblio Squad. The server keeps no other word. */
type HeardFrom =
    | 'instagram'
    | 'facebook'
    | 'tiktok'
    | 'google'
    | 'whatsapp'
    | 'website'
    | 'friend'
    | 'poster'
    | 'school'
    | 'passing'
    | 'other';

export interface VisitRequest {
    id: string;
    kind: 'VISIT' | 'ROOM';
    status: VisitStatus;
    name: string;
    /** "+21620123456" */
    phone: string;
    /** Digits for a wa.me link. Null for a landline. */
    whatsapp: string | null;
    profile: VisitProfile | null;
    /** "2026-12-24" */
    wantedOn: string | null;
    moment: VisitMoment | null;
    people: number | null;
    message: string | null;
    source: HeardFrom | null;
    locale: string;
    createdAt: string;
    contactedAt: string | null;
    cameAt: string | null;
    handledBy: string | null;
    /** The customer file with the same number, when there is one. */
    client: { id: string; name: string } | null;
    /** What this customer bought since the request. */
    bought: { amount: number; count: number } | null;
}

export interface VisitRequestList {
    /** False while the server cannot keep requests. */
    ready: boolean;
    requests: VisitRequest[];
}

function dataOf<T>(res: { status: number; data: unknown }): T {
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        const data = res.data as { error?: string; message?: string } | undefined;
        throw new ApiError(data?.error || data?.message || 'Request failed', res.status);
    }
    return (res.data as { data: T }).data;
}

const headers = () => CommonFunction.createHeaders({ withToken: true });

export async function fetchVisitRequests(): Promise<VisitRequestList> {
    return dataOf(await api.get('/api/growth/visits', await headers()));
}

/** `newest`: when the last request arrived, answered or not. */
export interface WaitingVisits {
    ready: boolean;
    waiting: number;
    newest: string | null;
}

export async function fetchWaitingVisits(): Promise<WaitingVisits> {
    return dataOf(await api.get('/api/growth/visits/waiting', await headers()));
}

export async function setVisitStatus(id: string, status: VisitStatus): Promise<void> {
    dataOf(await api.post(`/api/growth/visits/${id}/status`, { status }, await headers()));
}
