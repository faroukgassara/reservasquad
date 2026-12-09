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
        throw new Error(detail || body?.error || fallback);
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
