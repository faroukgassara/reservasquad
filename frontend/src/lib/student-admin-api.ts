import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export type StudentAccountStatus = 'ACTIVE' | 'INACTIVE';

export interface StudentSpaceSummary {
    accounts: number;
    active: number;
    inactive: number;
    joinedThisMonth: number;
    pointsInCirculation: number;
    earnedThisMonth: number;
    earnedTotal: number;
    spentTotal: number;
    spentThisMonth: number;
    refundedThisMonth: number;
}

export interface StudentSpaceRow {
    id: string;
    clientId: string | null;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    status: StudentAccountStatus;
    points: number;
    monthlyPoints: number;
    createdAt: string;
}

/** A row of the list; the spending and visit figures are not part of the student's detail page. */
export interface StudentSpaceListRow extends StudentSpaceRow {
    totalSpent: number;
    monthlySpent: number;
    visits: number;
}

export interface StudentPointEvent {
    id: string;
    delta: number;
    balanceAfter: number;
    reason: string;
    refType: string | null;
    note: string | null;
    label: string | null;
    createdAt: string;
}

export interface StudentSpaceDetail extends StudentSpaceRow {
    presenceDays: number;
    presenceThisMonth: number;
    referrals: number;
    subscription: {
        name: string;
        number: string;
        endDate: string;
        duration: number;
        unit: string;
    } | null;
    history: StudentPointEvent[];
}

export interface PaginatedStudents {
    data: StudentSpaceListRow[];
    meta: { total: number; currentPage: number; perPage: number; lastPage: number };
}

function unwrapData<T>(raw: { data?: T } | T): T {
    if (raw && typeof raw === 'object' && 'data' in raw) {
        return (raw as { data: T }).data;
    }
    return raw as T;
}

function errorMessage(data: unknown, fallback: string): string {
    if (data && typeof data === 'object' && 'message' in data) {
        const message = (data as { message: unknown }).message;
        if (typeof message === 'string') return message;
        if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
    }
    return fallback;
}

async function authHeaders() {
    return CommonFunction.createHeaders({ withToken: true });
}

export async function fetchStudentSpaceSummary(): Promise<StudentSpaceSummary> {
    const res = await api.get('/api/student-space/summary', await authHeaders());
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(errorMessage(res.data, 'Failed to load student space'), res.status);
    }
    return unwrapData<StudentSpaceSummary>(res.data as { data?: StudentSpaceSummary });
}

export async function fetchStudentSpaceStudents(params: {
    page?: number;
    perPage?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
}): Promise<PaginatedStudents> {
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/student-space/students${q ? `?${q}` : ''}`, await authHeaders());
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(errorMessage(res.data, 'Failed to load students'), res.status);
    }
    return unwrapData<PaginatedStudents>(res.data as { data?: PaginatedStudents });
}

export async function fetchStudentSpaceStudent(id: string): Promise<StudentSpaceDetail> {
    const res = await api.get(`/api/student-space/students/${id}`, await authHeaders());
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(errorMessage(res.data, 'Failed to load student'), res.status);
    }
    return unwrapData<StudentSpaceDetail>(res.data as { data?: StudentSpaceDetail });
}

export async function setStudentSpaceStatus(id: string, status: StudentAccountStatus): Promise<StudentSpaceDetail> {
    const res = await api.patch(`/api/student-space/students/${id}/status`, { status }, await authHeaders());
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(errorMessage(res.data, 'Failed to update status'), res.status);
    }
    return unwrapData<StudentSpaceDetail>(res.data as { data?: StudentSpaceDetail });
}

export async function setStudentSpacePoints(id: string, balance: number, note: string): Promise<StudentSpaceDetail> {
    const res = await api.post(`/api/student-space/students/${id}/points`, { balance, note }, await authHeaders());
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(errorMessage(res.data, 'Failed to update points'), res.status);
    }
    return unwrapData<StudentSpaceDetail>(res.data as { data?: StudentSpaceDetail });
}
