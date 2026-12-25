import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export type ProfessorPortalAccess = 'NONE' | 'INVITED' | 'ACTIVE';

export interface ProfessorRecord {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    specialty: string | null;
    specialPrice: number | null;
    portalAccess?: ProfessorPortalAccess;
    createdAt: string;
    updatedAt: string;
}

export interface ProfessorDetailRecord extends ProfessorRecord {
    portalAccess: ProfessorPortalAccess;
    unpaidTotal: number;
    unpaidCount: number;
    paidTotal: number;
    paidCount: number;
}

export interface PaginatedProfessors {
    data: ProfessorRecord[];
    meta: {
        total: number;
        currentPage: number;
        perPage: number;
        lastPage: number;
        prev: number | null;
        next: number | null;
        hasMore: boolean;
    };
}

function unwrapData<T>(raw: { data?: T } | T): T {
    if (raw && typeof raw === 'object' && 'data' in raw) {
        return (raw as { data: T }).data;
    }
    return raw as T;
}

export async function fetchProfessors(params: {
    page?: number;
    perPage?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
}): Promise<PaginatedProfessors> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/professors${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch professors', res.status);
    return unwrapData<PaginatedProfessors>(res.data as { data?: PaginatedProfessors });
}

export interface ProfessorStats {
    count: number;
    withSpecialty: number;
    withSpecialPrice: number;
}

export async function fetchProfessorStats(): Promise<ProfessorStats> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/professors/stats', headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch professor totals', res.status);
    return unwrapData<ProfessorStats>(res.data as { data?: ProfessorStats });
}

export async function fetchProfessorById(id: string): Promise<ProfessorDetailRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/professors/${id}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch professor', res.status);
    return unwrapData<ProfessorDetailRecord>(res.data as { data?: ProfessorDetailRecord });
}

/** What the teacher form sends. An emptied field goes out as null: left out, the server would keep the old text. */
export function toProfessorInput(
    values: Record<'firstName' | 'lastName' | 'email' | 'phone' | 'specialty' | 'specialPrice', string>,
) {
    return {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim() || null,
        phone: values.phone.trim() || null,
        specialty: values.specialty.trim() || null,
        specialPrice: values.specialPrice.trim() ? Number(values.specialPrice) : null,
    };
}

export type ProfessorInput = ReturnType<typeof toProfessorInput>;

export async function createProfessor(body: ProfessorInput): Promise<ProfessorRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/professors', body, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        throw new ApiError('Failed to create professor', res.status);
    }
    return unwrapData<ProfessorRecord>(res.data as { data?: ProfessorRecord });
}

export async function updateProfessor(id: string, body: Partial<ProfessorInput>): Promise<ProfessorRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/professors/${id}`, body, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        // The reason matters: a teacher invited to the portal cannot lose their e-mail address.
        const message =
            (res.data as { error?: string; message?: string })?.message ||
            (res.data as { error?: string })?.error ||
            'Failed to update professor';
        throw new ApiError(message, res.status);
    }
    return unwrapData<ProfessorRecord>(res.data as { data?: ProfessorRecord });
}

export async function deleteProfessor(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/professors/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to delete professor', res.status);
}

export async function fetchDeletedProfessors(params: {
    page?: number;
    perPage?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
}): Promise<PaginatedProfessors> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/professors/deleted${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch deleted professors', res.status);
    return unwrapData<PaginatedProfessors>(res.data as { data?: PaginatedProfessors });
}

export async function restoreProfessor(id: string): Promise<ProfessorRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/professors/${id}/restore`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const message =
            (res.data as { error?: string; message?: string })?.message ||
            (res.data as { error?: string })?.error ||
            'Failed to restore professor';
        throw new ApiError(message, res.status);
    }
    return unwrapData<ProfessorRecord>(res.data as { data?: ProfessorRecord });
}

export interface ProfessorRankingRow {
    professorId: string;
    firstName: string;
    lastName: string;
    specialty: string | null;
    revenue: number;
    paid: number;
    unpaid: number;
    hours: number;
    sessions: number;
    cancelled: number;
    avgPaymentDelayDays: number | null;
}

export interface ProfessorRanking {
    rows: ProfessorRankingRow[];
    totals: {
        revenue: number;
        paid: number;
        unpaid: number;
        hours: number;
        sessions: number;
        cancelled: number;
    };
}

export async function fetchProfessorRanking(params: { from?: string; to?: string }): Promise<ProfessorRanking> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    const q = sp.toString();
    const res = await api.get(`/api/professors/ranking${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch professor ranking', res.status);
    return unwrapData<ProfessorRanking>(res.data as { data?: ProfessorRanking });
}

export async function inviteProfessorToPortal(id: string): Promise<{ email: string; resent: boolean }> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/professors/${id}/invite`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const body = res.data as { message?: string; error?: string } | undefined;
        throw new ApiError(body?.message || body?.error || 'Failed to send the invitation', res.status);
    }
    return unwrapData<{ email: string; resent: boolean }>(res.data as { data?: { email: string; resent: boolean } });
}

export async function setProfessorPortalPassword(id: string, newPassword: string): Promise<{ email: string }> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/professors/${id}/password`, { newPassword }, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const body = res.data as { message?: string; error?: string } | undefined;
        throw new ApiError(body?.message || body?.error || 'Failed to update the password', res.status);
    }
    return unwrapData<{ email: string }>(res.data as { data?: { email: string } });
}

export async function hardDeleteProfessor(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/professors/${id}/hard`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to permanently delete professor', res.status);
}


export async function fetchAllProfessorsForExport(params: {
    search?: string;
}): Promise<ProfessorRecord[]> {
    const firstPage = await fetchProfessors({
        page: 1,
        perPage: 100,
        search: params.search,
    });
    const all = [...(firstPage?.data ?? [])];
    const lastPage = firstPage?.meta?.lastPage ?? 1;

    if (lastPage > 1) {
        const remainingPages = [];
        for (let p = 2; p <= lastPage; p++) {
            remainingPages.push(
                fetchProfessors({
                    page: p,
                    perPage: 100,
                    search: params.search,
                }),
            );
        }
        const results = await Promise.all(remainingPages);
        for (const res of results) {
            all.push(...(res?.data ?? []));
        }
    }
    return all;
}

/** Teacher space (admin): the teachers' portal accounts. */
export interface TeacherPortalSummary {
    teachers: number;
    active: number;
    invited: number;
    withoutAccount: number;
    bookings: number;
}

export interface TeacherPortalAccount {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    specialty: string | null;
    portalAccess: ProfessorPortalAccess;
    /** Reservations the teacher booked from their portal account. */
    portalBookings: number;
}

export interface TeacherPortalAccountsPage {
    data: TeacherPortalAccount[];
    meta: { total: number; page: number; perPage: number };
}

export async function fetchTeacherPortalSummary(): Promise<TeacherPortalSummary> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/professors/portal/summary', headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch the teacher accounts', res.status);
    return unwrapData<TeacherPortalSummary>(res.data as { data?: TeacherPortalSummary });
}

export async function fetchTeacherPortalAccounts(params: {
    page: number;
    perPage: number;
    access?: ProfessorPortalAccess;
    search?: string;
}): Promise<TeacherPortalAccountsPage> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams({ page: String(params.page), perPage: String(params.perPage) });
    if (params.access) sp.set('access', params.access);
    if (params.search) sp.set('search', params.search);
    const res = await api.get(`/api/professors/portal/accounts?${sp.toString()}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch the teacher accounts', res.status);
    return unwrapData<TeacherPortalAccountsPage>(res.data as { data?: TeacherPortalAccountsPage });
}

export interface TeacherPortalBooking {
    id: string;
    title: string | null;
    roomName: string;
    startAt: string;
    endAt: string;
    status: 'CONFIRMED' | 'CANCELLED';
    price: number;
    isPaid: boolean;
}

export interface TeacherPortalAccountDetail extends Omit<TeacherPortalAccount, 'portalBookings'> {
    accountCreatedAt: string | null;
    bookings: { total: number; upcoming: number; thisMonth: number };
    recentBookings: TeacherPortalBooking[];
}

export async function fetchTeacherPortalAccount(id: string): Promise<TeacherPortalAccountDetail> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/professors/portal/accounts/${encodeURIComponent(id)}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch the teacher account', res.status);
    return unwrapData<TeacherPortalAccountDetail>(res.data as { data?: TeacherPortalAccountDetail });
}
