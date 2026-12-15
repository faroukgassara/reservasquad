import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export interface RoomRecord {
    id: string;
    name: string;
    capacity: number;
    pricePerHour: number | string;
    imageUrl: string | null;
    /** Students can book this room from their space. */
    studentBookable?: boolean;
    createdAt: string;
    updatedAt: string;
    deletedAt?: string | null;
}

export interface PaginatedRooms {
    data: RoomRecord[];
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

export async function fetchRooms(params: {
    page?: number;
    perPage?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
}): Promise<PaginatedRooms> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/rooms${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch rooms', res.status);
    return unwrapData<PaginatedRooms>(res.data as { data?: PaginatedRooms });
}

export interface RoomStats {
    count: number;
    totalCapacity: number;
    averagePricePerHour: number;
}

export async function fetchRoomStats(): Promise<RoomStats> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/rooms/stats', headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch room totals', res.status);
    return unwrapData<RoomStats>(res.data as { data?: RoomStats });
}

export async function uploadRoomImage(file: File): Promise<string> {
    const headers = await CommonFunction.createHeaders({ withToken: true, contentType: null });
    const formData = new FormData();
    formData.append('file', file);

    const res = await api.post('/api/rooms/upload', formData, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        const errorData = res.data as { message?: string; error?: string };
        throw new ApiError(errorData?.message || errorData?.error || 'Échec du téléversement de l\'image', res.status);
    }
    const data = unwrapData<{ url: string }>(res.data as { data?: { url: string } });
    return data.url;
}

export async function createRoom(body: {
    name: string;
    capacity: number;
    pricePerHour: number;
    imageUrl?: string;
    studentBookable?: boolean;
}): Promise<RoomRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/rooms', body, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        throw new ApiError('Failed to create room', res.status);
    }
    return unwrapData<RoomRecord>(res.data as { data?: RoomRecord });
}

export async function updateRoom(
    id: string,
    body: Partial<{
        name: string;
        capacity: number;
        pricePerHour: number;
        imageUrl: string;
        studentBookable: boolean;
    }>,
): Promise<RoomRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/rooms/${id}`, body, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update room', res.status);
    return unwrapData<RoomRecord>(res.data as { data?: RoomRecord });
}

export async function deleteRoom(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/rooms/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to delete room', res.status);
}

export async function fetchDeletedRooms(params: {
    page?: number;
    perPage?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
}): Promise<PaginatedRooms> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.perPage) sp.set('perPage', String(params.perPage));
    if (params.search) sp.set('search', params.search);
    if (params.sortBy) sp.set('sortBy', params.sortBy);
    if (params.sortOrder) sp.set('sortOrder', params.sortOrder);
    const q = sp.toString();
    const res = await api.get(`/api/rooms/deleted${q ? `?${q}` : ''}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch deleted rooms', res.status);
    return unwrapData<PaginatedRooms>(res.data as { data?: PaginatedRooms });
}

export async function restoreRoom(id: string): Promise<RoomRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/rooms/${id}/restore`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const message =
            (res.data as { error?: string; message?: string })?.message ||
            (res.data as { error?: string })?.error ||
            'Failed to restore room';
        throw new ApiError(message, res.status);
    }
    return unwrapData<RoomRecord>(res.data as { data?: RoomRecord });
}

export async function hardDeleteRoom(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/rooms/${id}/hard`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError('Failed to permanently delete room', res.status);
    }
}

