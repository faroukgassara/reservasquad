import { ApiError } from '@/lib/api-error';
import { prepareProfilePhoto } from '@/lib/story-image';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

async function studentGet<T>(path: string, errorMessage: string): Promise<T> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/student/${path}`, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const message =
            (res.data as { error?: string; message?: string })?.error ||
            (res.data as { message?: string })?.message ||
            errorMessage;
        throw new ApiError(message, res.status);
    }
    return (res.data as { data: T }).data;
}

/** A paid pass waiting for the current one to end. */
export interface StudentNextPass {
    productName: string;
    duration: number;
    unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';
    startDate: string;
    endDate: string;
}

export interface StudentMe {
    profile: {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        phone: string | null;
        imageUrl: string | null;
        clientId: string;
        cin: string | null;
    };
    points: {
        balance: number;
        monthlyRank: number | null;
        monthlyPoints: number;
    };
    subscription: {
        id: string;
        number: number;
        status: string;
        isActive: boolean;
        isExpired: boolean;
        productName: string;
        duration: number;
        unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';
        startDate: string;
        endDate: string;
        /** The exact end, when it comes before midnight: a Demi-journée (JOUR) stops at 15:00 in Tunis. */
        closesAt: string | null;
        cardToken: string;
        cardUrl: string | null;
    } | null;
    nextPass: StudentNextPass | null;
    /** Their Demi-journée (JOUR) stopped at 15:00 and nothing else runs. */
    morningEnded: boolean;
    /** The current pass is in its last days and nothing is paid after it. */
    canRenew: boolean;
    programStartedAt: string;
}

export interface StudentPass {
    id: string;
    name: string;
    price: number;
    imageUrl: string | null;
    duration: number | null;
    unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | null;
    /** Tunis wall-clock window for single-day reception passes, e.g. "08:00–15:00". */
    hours?: string | null;
}

export interface StudentLeaderboardEntry {
    rank: number;
    clientId: string;
    firstName: string;
    /** Only the last-name initial is ever sent. */
    lastName: string;
    value: number;
    unit: 'days' | 'hours' | 'pts';
}

export interface StudentLeaderboard {
    type: 'purchases' | 'hours';
    period: 'month';
    available: boolean;
    from?: string;
    to?: string;
    entries: StudentLeaderboardEntry[];
}

export interface StudentPointEvent {
    id: string;
    delta: number;
    balanceAfter: number;
    reason: string;
    label: string | null;
    refType: string | null;
    refId: string | null;
    note: string | null;
    createdAt: string;
}

export const fetchStudentMe = () => studentGet<StudentMe>('me', 'Failed to load student profile');

export async function updateStudentProfile(body: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    cin?: string;
}): Promise<StudentMe> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.patch('/api/student/me', body, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not update profile',
            res.status,
        );
    }
    return (res.data as { data: StudentMe }).data;
}

export async function changeStudentPassword(body: {
    currentPassword: string;
    newPassword: string;
}): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/me/password', body, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not change password',
            res.status,
        );
    }
}

export async function uploadStudentAvatar(file: File): Promise<StudentMe> {
    const headers = await CommonFunction.createHeaders({ withToken: true, contentType: null });
    const formData = new FormData();
    formData.append('file', await prepareProfilePhoto(file));
    const res = await api.post('/api/student/me/avatar', formData, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not upload photo',
            res.status,
        );
    }
    return (res.data as { data: StudentMe }).data;
}

export const fetchStudentPasses = () =>
    studentGet<StudentPass[]>('passes', 'Failed to load membership passes');

export interface StudentEnterApplication {
    id: string;
    number: number;
    status: string;
    productName: string;
    total: number;
    amountPaid: number;
    startDate: string;
    endDate: string;
    isNightSupplement: boolean;
    /** True after the reception till has scanned the request QR. */
    claimTokenUsed?: boolean;
    /** Full QR payload (`BS-PASS:…`) while awaiting scan; null once used/expired without refresh. */
    claimQrPayload?: string | null;
    claimExpiresAt?: string | null;
}

export interface StudentEnterState {
    profile: {
        firstName: string;
        lastName: string;
        clientId: string;
    };
    subscription: StudentMe['subscription'];
    morningEnded: boolean;
    nextPass: StudentNextPass | null;
    /** Set when a pass asked for now would follow the current one. */
    renewal: { startDate: string; productId: string | null } | null;
    /** With a current pass, this is the renewal request. */
    todayApplication: StudentEnterApplication | null;
    canApply: boolean;
    passes: StudentPass[];
    /** Staying after 15:00 with a Demi-journée (JOUR): what to ask for, or that it is paid. */
    nightSupplement: { paid: boolean; pass: StudentPass | null };
    /** Set when the opening calendar says Biblio Squad is closed today; no pass can be asked for. */
    closedToday: { note: string | null } | null;
}

export const fetchStudentEnter = () =>
    studentGet<StudentEnterState>('enter', 'Failed to load entrance state');

export async function applyStudentPass(productId: string): Promise<{
    subscriptionId: string;
    number: number;
    status: string;
    productName: string;
    total: number;
    startDate: string;
    endDate: string;
    claimQrPayload: string;
    claimExpiresAt: string;
}> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/passes/apply', { productId }, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not apply for this pass',
            res.status,
        );
    }
    return (
        res.data as {
            data: {
                subscriptionId: string;
                number: number;
                status: string;
                productName: string;
                total: number;
                startDate: string;
                endDate: string;
                claimQrPayload: string;
                claimExpiresAt: string;
            };
        }
    ).data;
}

export interface StudentBuvetteProduct {
    id: string;
    name: string;
    price: number;
    imageUrl: string | null;
}

export interface StudentBuvetteCategory {
    id: string;
    name: string | null;
    imageUrl: string | null;
    products: StudentBuvetteProduct[];
}

export interface StudentBuvettePendingOrder {
    id: string;
    number: number;
    status: string;
    total: number;
    amountPaid: number;
    /** When the snack bar said it is ready; null while it is being prepared. */
    readyAt: string | null;
    createdAt: string;
    lines: { productName: string; quantity: number; total: number }[];
}

export interface StudentBuvetteState {
    categories: StudentBuvetteCategory[];
    pendingOrders: StudentBuvettePendingOrder[];
}

export const fetchStudentBuvette = () =>
    studentGet<StudentBuvetteState>('buvette', 'Failed to load buvette');

export async function createStudentBuvetteOrder(
    lines: { productId: string; quantity: number }[],
): Promise<{
    orderId: string;
    number: number;
    status: string;
    total: number;
    amountPaid: number;
    lines: { productId: string | null; productName: string; quantity: number; total: number }[];
}> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/buvette/orders', { lines }, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not place the order',
            res.status,
        );
    }
    return (
        res.data as {
            data: {
                orderId: string;
                number: number;
                status: string;
                total: number;
                amountPaid: number;
                lines: { productId: string | null; productName: string; quantity: number; total: number }[];
            };
        }
    ).data;
}

export const fetchStudentLeaderboard = (type: 'purchases' | 'hours' = 'purchases') =>
    studentGet<StudentLeaderboard>(`leaderboard?type=${type}&period=month`, 'Failed to load leaderboard');

/** Only the student's own place and the rival next to them, for the home page. */
export const fetchMyLeaderboardPlace = () =>
    studentGet<StudentLeaderboard>('leaderboard?type=purchases&period=month&around=me', 'Failed to load leaderboard');

export const fetchStudentPointsHistory = (page = 1, perPage = 20) =>
    studentGet<{
        data: StudentPointEvent[];
        meta: { total: number; page: number; perPage: number; pageCount: number };
    }>(`points/history?page=${page}&perPage=${perPage}`, 'Failed to load points history');

export interface StudentRewardPass {
    id: string;
    name: string;
    price: number;
    imageUrl: string | null;
    duration: number | null;
    unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | null;
    pointsCost: number;
}

export interface StudentRewardProduct {
    id: string;
    name: string;
    price: number;
    imageUrl: string | null;
    pointsCost: number;
}

export interface StudentRewardCategory {
    id: string;
    name: string | null;
    imageUrl: string | null;
    products: StudentRewardProduct[];
}

export interface StudentRewardsCatalog {
    pointsBalance: number;
    canRedeemPass: boolean;
    passBlockReason: 'active' | 'pending_today' | null;
    existingPass: {
        productName: string;
        status: string;
        endDate: string;
    } | null;
    passes: StudentRewardPass[];
    categories: StudentRewardCategory[];
}

export const fetchStudentRewards = () =>
    studentGet<StudentRewardsCatalog>('rewards', 'Failed to load rewards');

export interface PresenceRewardTierView {
    key: string;
    threshold: number;
    rewardKind: 'pass' | 'buvette';
    productId: string;
    label: string;
    /** The product handed over when this tier is claimed; null if it no longer exists. */
    reward?: {
        name: string;
        price: number;
        imageUrl: string | null;
        duration: number | null;
        unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | null;
    } | null;
    progress: number;
    claimed: boolean;
    claimable: boolean;
}

export interface StudentPresenceSummary {
    enabled: boolean;
    totalDays: number;
    monthlyDays: number;
    currentStreak: number;
    monthKey?: string;
    stamp: {
        cardSize: number;
        progressInCard: number;
        /** 0-based number of the card shown; the card starts over once full. */
        cardIndex?: number;
        tiers: PresenceRewardTierView[];
    };
    monthly: {
        progress: number;
        tiers: PresenceRewardTierView[];
    };
    streak: {
        progress: number;
        tiers: PresenceRewardTierView[];
    };
}

export const fetchStudentPresence = () =>
    studentGet<StudentPresenceSummary>('presence', 'Failed to load presence rewards');

/** The student's own credit (what they owe). Read-only: paying happens at the front desk. */
export interface StudentCredit {
    totalCredit: number;
    totalPaid: number;
    remaining: number;
    credits: {
        id: string;
        date: string;
        label: string | null;
        quantity: number | null;
        amount: number;
        paid: number;
        remaining: number;
        payments: { id: string; date: string; amount: number }[];
    }[];
}

export interface StudentRoom {
    id: string;
    name: string;
    capacity: number;
    pricePerHour: number;
    imageUrl: string | null;
}

export interface StudentRoomBooking {
    id: string;
    room: { id: string; name: string; imageUrl: string | null };
    startAt: string;
    endAt: string;
    price: number;
    isPaid: boolean;
    /** The price minus what the till already took. */
    toPay: number;
    canCancel: boolean;
}

export interface StudentRooms {
    /** Tunis day, "YYYY-MM-DD". */
    today: string;
    daysAhead: number;
    maxHours: number;
    maxComing: number;
    cancelHours: number;
    rooms: StudentRoom[];
    /** Coming, or over and still to pay. */
    bookings: StudentRoomBooking[];
}

export interface StudentRoomSlot {
    startAt: string;
    endAt: string;
    free: boolean;
}

export const STUDENT_ROOMS_QUERY_KEY = ['student-rooms'] as const;

export const fetchStudentRooms = () => studentGet<StudentRooms>('rooms', 'Failed to load the rooms');

export const fetchStudentRoomSlots = (roomId: string, date: string) =>
    studentGet<{ date: string; slots: StudentRoomSlot[] }>(`rooms/${roomId}/slots?date=${date}`, 'Failed to load the hours');

async function studentPost<T>(path: string, body: object, errorMessage: string): Promise<T> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/student/${path}`, body, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        const data = res.data as { error?: string; message?: string } | undefined;
        throw new ApiError(data?.error || data?.message || errorMessage, res.status);
    }
    return (res.data as { data: T }).data;
}

/** Only before the till scans the QR. */
export const cancelStudentPass = (id: string) =>
    studentPost<{ id: string }>(`passes/${id}/cancel`, {}, 'Could not cancel the request');

export const bookStudentRoom = (body: { roomId: string; date: string; startAt: string; hours: number }) =>
    studentPost<StudentRoomBooking>('rooms/book', body, 'Could not book the room');

export const cancelStudentRoomBooking = (id: string) =>
    studentPost<{ id: string }>(`rooms/bookings/${id}/cancel`, {}, 'Could not cancel the booking');

export const STUDENT_CREDIT_QUERY_KEY = ['student-credit'] as const;

/** Referral (parrainage): share code, invited friends, points earned from them. */
export interface StudentReferral {
    code: string | null;
    rewardPoints: number;
    inviteLimit: number;
    invitesUsed: number;
    invitesRemaining: number;
    canInvite: boolean;
    earnedPoints: number;
    friends: { id: string; name: string; joinedAt: string | null; rewardedAt: string | null }[];
}

export const fetchStudentReferral = () => studentGet<StudentReferral>('referral', 'Failed to load your referrals');

export const fetchStudentCredit = () => studentGet<StudentCredit>('credit', 'Failed to load your credit');

export async function claimStudentPresenceReward(body: {
    track: 'STAMP' | 'MONTHLY' | 'STREAK';
    tierKey: string;
}): Promise<{ label: string; summary: StudentPresenceSummary }> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/presence/claim', body, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not claim presence reward',
            res.status,
        );
    }
    return (res.data as { data: { label: string; summary: StudentPresenceSummary } }).data;
}


export async function redeemStudentReward(body: {
    kind: 'pass' | 'buvette';
    productId: string;
    quantity?: number;
}): Promise<{
    kind: 'pass' | 'buvette';
    pointsCost: number;
    pointsBalance: number;
}> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/student/rewards/redeem', body, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not redeem this reward',
            res.status,
        );
    }
    return (
        res.data as {
            data: { kind: 'pass' | 'buvette'; pointsCost: number; pointsBalance: number };
        }
    ).data;
}

export interface EspaceJoinInfo {
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    needsEmail: boolean;
    status: 'needs_profile' | 'needs_activation' | 'ready';
}

export async function fetchEspaceJoinInfo(token: string): Promise<EspaceJoinInfo> {
    const headers = await CommonFunction.createHeaders({ withToken: false });
    const res = await api.get(`/api/student/join/${token}`, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const error = new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Invite not found',
            res.status,
        );
        // The status tells a dead invite apart from a server that could not answer.
        throw Object.assign(error, { status: res.status });
    }
    return (res.data as { data: EspaceJoinInfo }).data;
}

/** Masked email (e.g. "ma*****@gmail.com"): the invite QR never reveals the full address. */
export type EspaceJoinResult = { action: 'activated' | 'login' | 'check_email'; email: string };

export async function resendEspaceJoinActivation(token: string): Promise<EspaceJoinResult> {
    const headers = await CommonFunction.createHeaders({ withToken: false });
    const res = await api.post(`/api/student/join/${token}/resend-activation`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not send the activation email',
            res.status,
        );
    }
    return (res.data as { data: EspaceJoinResult }).data;
}

export async function completeEspaceJoin(
    token: string,
    body: { password: string; email?: string; phone?: string },
): Promise<EspaceJoinResult> {
    const headers = await CommonFunction.createHeaders({ withToken: false });
    const res = await api.post(`/api/student/join/${token}/complete`, body, headers);
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Could not complete profile',
            res.status,
        );
    }
    return (res.data as { data: EspaceJoinResult }).data;
}
