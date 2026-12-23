import { ApiError } from '@/lib/api-error';
import { prepareProfilePhoto } from '@/lib/story-image';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export interface CreditTotals {
    totalCredit: number;
    totalPaid: number;
    remaining: number;
}

export interface CreditClientRecord {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    email?: string | null;
    address?: string | null;
    taxId?: string | null;
    cin?: string | null;
    /** Profile photo from the linked student-space account. */
    imageUrl?: string | null;
    newsletterOptOut?: boolean;
    newsletterToken?: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt?: string | null;
}

export interface CreditClientListItem extends CreditClientRecord, CreditTotals {
    /** Sign-in email of the linked student account; can differ from the email on the card. */
    accountEmail?: string | null;
    creditCount: number;
}

export interface CreditPaymentRecord {
    id: string;
    creditId: string;
    date: string;
    amount: number | string;
    note: string | null;
    createdAt: string;
}

export interface CreditRecord extends CreditTotals {
    id: string;
    clientId: string;
    date: string;
    amount: number | string;
    description: string | null;
    payments: CreditPaymentRecord[];
    createdAt: string;
}

/** Days are "2026-12-22" in Tunis. */
export interface ClientHistory {
    spent: number;
    firstDay: string | null;
    /** The last purchase or scan at the door. */
    lastDay: string | null;
    /** The last day of the last pass: today or later while one is running. */
    passUntil: string | null;
}

export interface CreditClientDetail extends CreditClientRecord, CreditTotals {
    credits: CreditRecord[];
    history?: ClientHistory;
    /** The client has a student account, which is where the photo is kept. */
    canSetPhoto?: boolean;
}

export interface CreditSummary extends CreditTotals {
    clientsWithBalance: number;
}

export interface PaginatedCreditClients {
    data: CreditClientListItem[];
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

export const CREDIT_ERROR_PAYMENT_EXCEEDS = 'Payment exceeds the remaining amount';
export const CREDIT_ERROR_REGISTER_PAYMENT = 'Register payments must be refunded from the register';
export const CREDIT_ERROR_DEBT_REPAID = 'Part of this debt was repaid: undo that repayment first';
export const CREDIT_ERROR_DEBT_FROM_SALE = 'This debt is the rest of a till sale: refund that sale instead';

export function todayDateInputValue(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function unwrapData<T>(raw: { data?: T } | T): T {
    if (raw && typeof raw === 'object' && 'data' in raw) {
        return (raw as { data: T }).data;
    }
    return raw as T;
}

function errorFrom({ status, data }: { status: number; data: unknown }, fallback: string): Error {
    const body = data as { message?: string | string[]; error?: string } | undefined;
    const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
    return new ApiError(message || body?.error || fallback, status);
}

function isSuccess(status: number): boolean {
    return status === HttpStatus.SuccessOK || status === HttpStatus.SuccessCreated;
}

export async function fetchCreditSummary(): Promise<CreditSummary> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/credits/summary', headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to fetch credit summary');
    return unwrapData<CreditSummary>(res.data as { data?: CreditSummary });
}

export async function fetchCreditClients(params: {
    page?: number;
    perPage?: number;
    search?: string;
    filter?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}): Promise<PaginatedCreditClients> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.filter && params.filter !== 'all') sp.set('filter', params.filter);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/credits/clients${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to fetch credit clients');
    return unwrapData<PaginatedCreditClients>(res.data as { data?: PaginatedCreditClients });
}

export async function fetchCreditClient(id: string): Promise<CreditClientDetail> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/credits/clients/${id}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to fetch credit client');
    return unwrapData<CreditClientDetail>(res.data as { data?: CreditClientDetail });
}

export interface ClientEspaceQr {
    clientId: string;
    firstName: string;
    lastName: string;
    email: string | null;
    espaceToken: string;
    inviteUrl: string;
    status: 'needs_profile' | 'needs_activation' | 'ready';
}

export async function fetchClientEspaceQr(id: string): Promise<ClientEspaceQr> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/credits/clients/${id}/espace-qr`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to load espace QR');
    return unwrapData<ClientEspaceQr>(res.data as { data?: ClientEspaceQr });
}

/** Admin sets the client's student-space password; creates the account when the client has none. */
export async function setClientPassword(id: string, password: string): Promise<{ created: boolean; email: string }> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/credits/clients/${id}/password`, { password }, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to set the password');
    return unwrapData<{ created: boolean; email: string }>(res.data as { data?: { created: boolean; email: string } });
}

export async function setClientPhoto(id: string, file: File): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true, contentType: null });
    const formData = new FormData();
    formData.append('file', await prepareProfilePhoto(file));
    const res = await api.post(`/api/credits/clients/${id}/photo`, formData, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to change the photo');
}

export interface CreditClientInput {
    firstName: string;
    lastName: string;
    phone?: string;
    email?: string;
    address?: string;
    taxId?: string;
    cin?: string;
    newsletterOptOut?: boolean;
}

export async function createCreditClient(body: CreditClientInput): Promise<CreditClientRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/credits/clients', body, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to create client');
    return unwrapData<CreditClientRecord>(res.data as { data?: CreditClientRecord });
}

export async function updateCreditClient(
    id: string,
    body: Partial<CreditClientInput>,
): Promise<CreditClientRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/credits/clients/${id}`, body, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to update client');
    return unwrapData<CreditClientRecord>(res.data as { data?: CreditClientRecord });
}

export async function deleteCreditClient(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/credits/clients/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to delete client');
}

export async function fetchDeletedCreditClients(params: {
    page?: number;
    perPage?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}): Promise<PaginatedCreditClients> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/credits/clients/deleted${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to fetch deleted credit clients');
    return unwrapData<PaginatedCreditClients>(res.data as { data?: PaginatedCreditClients });
}

export async function restoreCreditClient(id: string): Promise<CreditClientRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/credits/clients/${id}/restore`, {}, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to restore client');
    return unwrapData<CreditClientRecord>(res.data as { data?: CreditClientRecord });
}

export async function hardDeleteCreditClient(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/credits/clients/${id}/hard`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to permanently delete client');
}

export async function createCredit(body: {
    clientId: string;
    date: string;
    productId: string;
    quantity: number;
    description?: string;
}): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/credits/items', body, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to create credit');
}

export async function deleteCredit(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/credits/items/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to delete credit');
}

export async function addCreditPayment(
    creditId: string,
    body: { date: string; amount: number; note?: string },
): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/credits/items/${creditId}/payments`, body, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, 'Failed to record payment');
}

export async function deleteCreditPayment(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/credits/payments/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, 'Failed to delete payment');
}


export async function fetchAllCreditClientsForExport(params: {
    search?: string;
    filter?: string;
}): Promise<CreditClientListItem[]> {
    const firstPage = await fetchCreditClients({
        page: 1,
        perPage: 100,
        search: params.search,
        filter: params.filter,
    });
    const all = [...(firstPage?.data ?? [])];
    const lastPage = firstPage?.meta?.lastPage ?? 1;

    if (lastPage > 1) {
        const remainingPages = [];
        for (let p = 2; p <= lastPage; p++) {
            remainingPages.push(
                fetchCreditClients({
                    page: p,
                    perPage: 100,
                    search: params.search,
                    filter: params.filter,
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
