import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export type WheelPrizeKind = 'nothing' | 'points' | 'buvette' | 'pass';

export interface WheelSlice {
    key: string;
    label: string;
    kind: WheelPrizeKind;
    percent: number;
    points?: number;
    productId?: string;
}

export interface WheelSettings {
    enabled: boolean;
    freeSpins: number;
    spinCost: number;
    slices: WheelSlice[];
}

export interface WheelState {
    enabled: boolean;
    slices: Pick<WheelSlice, 'key' | 'label' | 'kind'>[];
    freeSpins: number;
    freeSpinsLeft: number;
    nextFreeAt: string | null;
    spinCost: number;
    balance: number;
}

export interface WheelSpinRecord {
    id: string;
    createdAt: string;
    client: { id: string; firstName: string; lastName: string };
    label: string;
    prizeKind: WheelPrizeKind;
    points: number | null;
    /** Points paid for the spin: 0 for a free one. */
    cost: number;
    productName: string | null;
    documentNumber: string | null;
    /** A buvette prize: whether it was collected. null for the other prizes. */
    handedOver: boolean | null;
}

export interface WheelHistoryPage {
    data: WheelSpinRecord[];
    meta: { total: number; page: number; perPage: number };
}

export interface WheelSpinResult {
    sliceKey: string;
    label: string;
    kind: WheelPrizeKind;
    points: number | null;
    paid: boolean;
    state: WheelState;
}

function unwrap<T>(res: { status: number; data: unknown }, fallback: string): T {
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        const body = res.data as { error?: string; message?: string | string[] };
        const detail = Array.isArray(body?.message) ? body.message.join(' · ') : body?.message;
        throw new ApiError(detail || body?.error || fallback, res.status);
    }
    return (res.data as { data: T }).data;
}

const authHeaders = () => CommonFunction.createHeaders({ withToken: true });

export const fetchWheelState = async () =>
    unwrap<WheelState>(await api.get('/api/student/wheel', await authHeaders()), 'Failed to load the wheel');

export const spinWheel = async (pay: boolean) =>
    unwrap<WheelSpinResult>(
        await api.post('/api/student/wheel/spin', { pay }, await authHeaders()),
        'The spin failed',
    );

export const fetchWheelSettings = async () =>
    unwrap<WheelSettings>(
        await api.get('/api/pos/wheel-settings', await authHeaders()),
        'Failed to load the wheel settings',
    );

export const updateWheelSettings = async (body: WheelSettings) =>
    unwrap<WheelSettings>(
        await api.put('/api/pos/wheel-settings', body, await authHeaders()),
        'Failed to save the wheel settings',
    );

export interface WheelHistoryFilters {
    search?: string;
    prizeKind?: WheelPrizeKind;
    result?: 'won' | 'lost';
    spin?: 'free' | 'paid';
    status?: 'toHandOver' | 'handedOver';
    dateFrom?: string;
    dateTo?: string;
}

export const fetchWheelHistory = async (params: { page: number; perPage: number } & WheelHistoryFilters) => {
    const query = new URLSearchParams({ page: String(params.page), perPage: String(params.perPage) });
    for (const key of ['search', 'prizeKind', 'result', 'spin', 'status', 'dateFrom', 'dateTo'] as const) {
        const value = params[key]?.trim();
        if (value) query.set(key, value);
    }
    return unwrap<WheelHistoryPage>(
        await api.get(`/api/pos/wheel-settings/history?${query.toString()}`, await authHeaders()),
        'Failed to load the spin history',
    );
};
