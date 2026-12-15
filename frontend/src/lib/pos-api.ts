import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';
const api = new Api();

type Money = number | string;

export type PosProductType = 'STOCKABLE' | 'CONSUMABLE';
export type PosPaymentMethod = 'CASH' | 'BANK' | 'CLIENT_ACCOUNT';
export type PosOrderStatus = 'PAID' | 'REFUND';
export interface PosUserRef {
    id: string;
    firstName: string;
    lastName: string;
}

export interface PosCategory {
    id: string;
    name: string;
    imageUrl: string | null;
    sortOrder: number;
    showOnMenu: boolean;
    productCount?: number;
}

export interface PosProduct {
    id: string;
    name: string;
    categoryId: string | null;
    category: Pick<PosCategory, 'id' | 'name' | 'imageUrl'> | null;
    imageUrl: string | null;
    price: Money;
    cost: Money;
    type: PosProductType;
    availableInPos: boolean;
    /** False: paying for this product earns no loyalty points. */
    eligibleForPoints: boolean;
    /** False: till only, hidden from the student space and the public menu. */
    visibleToClients: boolean;
    stockQty: Money;
    minStock?: Money | null;
    barcode: string | null;
    /** All barcodes (primary first). Till scans match any entry. */
    barcodes?: string[];
    reference: string | null;
    taxRate: Money;
    subscriptionDuration: number | null;
    subscriptionUnit: SubscriptionUnit | null;
    deletedAt?: string | null;
}

/** Primary + extra barcodes (deduped), for search and HID matching. */
export function posProductBarcodes(product: Pick<PosProduct, 'barcode' | 'barcodes'>): string[] {
    if (product.barcodes?.length) return product.barcodes;
    return product.barcode ? [product.barcode] : [];
}

export function posProductMatchesCode(
    product: Pick<PosProduct, 'barcode' | 'barcodes' | 'reference'>,
    code: string,
): boolean {
    const needle = code.trim().toLowerCase();
    if (!needle) return false;
    if (product.reference?.toLowerCase() === needle) return true;
    return posProductBarcodes(product).some((b) => b.toLowerCase() === needle);
}

export interface PosProductInput {
    name: string;
    categoryId: string | null;
    imageUrl?: string | null;
    price: number;
    cost: number;
    type: PosProductType;
    availableInPos: boolean;
    eligibleForPoints: boolean;
    visibleToClients: boolean;
    minStock?: number | null;
    barcode?: string | null;
    barcodes?: string[];
    reference: string | null;
    taxRate: number;
    subscriptionDuration: number | null;
    subscriptionUnit: SubscriptionUnit | null;
}

export const POS_TAX_RATES = [0, 7, 19] as const;

export interface PosProductStockMovements {
    bought: number;
    sold: number;
    soldOrdersCount?: number;
    remaining: number;
    stock?: number;
}

export interface PosStatsRange {
    startDate?: string;
    endDate?: string;
}

/** `margin`/`marginPct` are null when no sale in the period had a known cost. */
export interface PosProductSalesStats {
    unitsSold: number;
    revenue: number;
    ordersCount: number;
    margin: number | null;
    marginPct: number | null;
    costOfSales: number;
    costCoveragePct: number | null;
}

export interface PosProductStats {
    granularity: 'session' | 'month';
    sales: PosProductSalesStats & { avgSellingPrice: number | null };
    trend: { key: string; label: string; unitsSold: number; revenue: number; margin: number | null }[];
    purchases: {
        bought: number;
        totalSpent: number;
        avgPurchaseCost: number | null;
        lastPurchaseCost: number | null;
        lastPurchaseAt: string | null;
    };
    stock: { stock: number; sold: number; currentCost: number | null };
}

export interface PosProductListStats {
    productId: string;
    unitsSold: number;
    revenue: number;
    margin: number | null;
    marginPct: number | null;
    costCoveragePct: number | null;
}

export interface PosStockEntry {
    id: string;
    productId: string;
    quantity: Money;
    unitCost: Money;
    supplier: string | null;
    note: string | null;
    createdAt: string;
    createdBy: PosUserRef | null;
}

export interface PosSession {
    id: string;
    number: number;
    status: 'OPEN' | 'CLOSED';
    openedAt: string;
    openingCash: Money;
    openedBy: PosUserRef | null;
    closedAt: string | null;
    closedBy: PosUserRef | null;
    countedCash: Money | null;
    /** Takings set aside at closing; null on sessions closed before they were counted. */
    removedCash: Money | null;
    expectedCash: Money | null;
    difference: Money | null;
    cashPayments?: Money | number | null;
    closingNote: string | null;
    _count?: { orders: number };
}

export interface PosSessionSummary {
    session: PosSession;
    ordersCount: number;
    refundsCount: number;
    ordersTotal: number;
    openingCash: number;
    cashPayments: number;
    bankPayments: number;
    clientAccountPayments: number;
    expectedCash: number;
    revenue: number;
}

export interface PosClientRef {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    /** The photo of the client's account; only sent in the document lists. */
    user?: { imageUrl: string | null } | null;
}

export interface PosPayment {
    id: string;
    method: PosPaymentMethod;
    amount: Money;
}

export interface PosOrder {
    id: string;
    number: number;
    status: PosOrderStatus;
    total: Money;
    amountPaid: Money;
    change: Money;
    note: string | null;
    createdAt: string;
    cashier: PosUserRef | null;
    creditClient: PosClientRef | null;
    payments: PosPayment[];
    session: { id: string; number: number };
    refundOf: { id: string; number: number } | null;
}

export interface PosOrderLine {
    id: string;
    productId: string | null;
    saleOrderId: string | null;
    subscriptionId: string | null;
    creditId: string | null;
    invoiceId: string | null;
    productName: string;
    quantity: Money;
    unitPrice: Money;
    discountPct: Money;
    total: Money;
    refundedQuantity: number;
    refundableQuantity: number;
    /** Left on the client account when sold; a refund takes it back off the account. */
    onAccount: number;
}

export interface PosOrderDetail extends PosOrder {
    lines: PosOrderLine[];
    refunds: { id: string; number: number; total: Money; createdAt: string }[];
}

export interface PosOrderInput {
    /** The cart's number: sending it again returns the sale already recorded. */
    requestId?: string;
    lines: {
        productId?: string;
        saleOrderId?: string;
        /** With saleOrderId: the order item this line pays for (the ticket then shows its product name). */
        saleOrderLineId?: string;
        subscriptionId?: string;
        creditId?: string;
        invoiceId?: string;
        creditRemainder?: boolean;
        quantity: number;
        unitPrice: number;
        discountPct: number;
    }[];
    payments: { method: PosPaymentMethod; amount: number }[];
    creditClientId?: string;
    note?: string;
}

export interface Paginated<T> {
    data: T[];
    meta: {
        total: number;
        currentPage: number;
        perPage: number;
        lastPage: number;
        hasMore: boolean;
    };
}

export function formatOrderNumber(value: number): string {
    return String(value).padStart(4, '0');
}

export function formatSaleNumber(value: number): string {
    return `S${String(value).padStart(5, '0')}`;
}

export function formatPosDate(value: string | null | undefined): string {
    if (!value) return '—';
    return new Date(value).toLocaleDateString('fr-FR', { dateStyle: 'short', timeZone: 'UTC' });
}

export function toDateInput(value: string | Date | null | undefined): string {
    if (!value) return '';
    return new Date(value).toISOString().slice(0, 10);
}

/** Whole days from today to a date-only value such as a membership's end. */
export function daysUntil(endDate: string): number {
    const today = new Date(`${todayInput()}T00:00:00Z`).getTime();
    const end = new Date(`${toDateInput(endDate)}T00:00:00Z`).getTime();
    return Math.round((end - today) / 86_400_000);
}

export function formatPosDateTime(value: string | null | undefined): string {
    if (!value) return '—';
    return new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export function personName(person: { firstName: string; lastName: string } | null | undefined): string {
    return person ? `${person.firstName} ${person.lastName}`.trim() : '—';
}

export type PresenceKind = 'DAY_PASS' | 'SUBSCRIPTION';

export interface PresenceEntry {
    id: string;
    clientId: string;
    name: string;
    phone: string | null;
    imageUrl: string | null;
    arrivedAt: string;
    passName: string | null;
    passNumber: string | null;
    kind: PresenceKind | null;
    /** Morning demi-journée. After 15:00 this person is not counted as still in the centre. */
    halfDay: boolean;
    /** Checked in before 15:00 on a morning half-day pass. */
    expectedToLeave: boolean;
    countsInCentre: boolean;
}

export interface PresenceCounts {
    inCentre: number;
    halfDay: number;
    expectedToLeave: number;
}

export interface PresenceList {
    day: string;
    afterHalfDay: boolean;
    count: number;
    counts: PresenceCounts;
    entries: PresenceEntry[];
}

export const fetchPresenceToday = () => posGet<PresenceList>('presence', 'Failed to load presence');

export function toAmount(value: Money | null | undefined): number {
    const amount = Number(value ?? 0);
    return Number.isNaN(amount) ? 0 : amount;
}

export function round3(value: number): number {
    return Math.round(value * 1000) / 1000;
}

export function getSessionCashPayments(session: PosSession): number {
    if (session.cashPayments !== undefined && session.cashPayments !== null) {
        return toAmount(session.cashPayments);
    }
    if (session.expectedCash !== null && session.expectedCash !== undefined) {
        return round3(toAmount(session.expectedCash) - toAmount(session.openingCash));
    }
    return 0;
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

function withQuery(path: string, params: Record<string, string | number | boolean | undefined>) {
    const sp = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') sp.set(key, String(value));
    }
    const q = sp.toString();
    return q ? `${path}?${q}` : path;
}

async function posGet<T>(path: string, fallback: string): Promise<T> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/pos/${path}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, fallback);
    return unwrapData<T>(res.data as { data?: T });
}

async function posPost<T>(path: string, body: unknown, fallback: string): Promise<T> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/pos/${path}`, body, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, fallback);
    return unwrapData<T>(res.data as { data?: T });
}

async function posDelete(path: string, fallback: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/pos/${path}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw errorFrom(res, fallback);
}

export async function uploadPosImage(file: File, type: 'product' | 'category' = 'product'): Promise<string> {
    const headers = await CommonFunction.createHeaders({ withToken: true, contentType: null });
    const formData = new FormData();
    formData.append('file', file);

    const path = type === 'category' ? 'upload?type=category' : 'upload?type=product';
    const res = await api.post(`/api/pos/${path}`, formData, headers);
    if (!isSuccess(res.status)) throw errorFrom(res, "Échec du téléversement de l'image");
    const data = unwrapData<{ url: string }>(res.data as { data?: { url: string } });
    return data.url;
}

// Categories

export const fetchPosCategories = () =>
    posGet<PosCategory[]>('categories', 'Failed to fetch categories');

type PosCategoryBody = { name: string; sortOrder: number; showOnMenu: boolean; imageUrl?: string | null };

export const createPosCategory = (body: PosCategoryBody) =>
    posPost<PosCategory>('categories', body, 'Failed to create category');

export const updatePosCategory = (id: string, body: PosCategoryBody) =>
    posPost<PosCategory>(`categories/${id}`, body, 'Failed to update category');

export const deletePosCategory = (id: string) =>
    posDelete(`categories/${id}`, 'Failed to delete category');

// Products

export const fetchPosProducts = (params: {
    page?: number;
    perPage?: number;
    search?: string;
    categoryId?: string;
    type?: PosProductType;
    availableInPos?: boolean;
    subscription?: boolean;
    lowStockOnly?: boolean;
    outOfStockOnly?: boolean;
    missingCostOnly?: boolean;
    eligibleForPoints?: boolean;
}) =>
    posGet<Paginated<PosProduct>>(
        withQuery('products/list', {
            ...params,
            subscription: params.subscription ? 'true' : undefined,
            lowStockOnly: params.lowStockOnly ? 'true' : undefined,
            outOfStockOnly: params.outOfStockOnly ? 'true' : undefined,
            missingCostOnly: params.missingCostOnly ? 'true' : undefined,
        }),
        'Failed to fetch products',
    );

export interface PosLowStockResponse {
    total: number;
    items: PosProduct[];
}

export const fetchPosLowStockProducts = (limit = 10) =>
    posGet<PosLowStockResponse>(
        withQuery('products/low-stock', { limit }),
        'Failed to fetch low stock products',
    );

export const fetchAvailablePosProducts = () =>
    posGet<PosProduct[]>('products/available', 'Failed to fetch products');

export const fetchPosProductsInventory = (params?: {
    categoryId?: string;
    search?: string;
    availableInPos?: boolean;
    stockableOnly?: boolean;
}) =>
    posGet<PosProduct[]>(
        withQuery('products/inventory', {
            categoryId: params?.categoryId,
            search: params?.search,
            availableInPos: params?.availableInPos,
            stockableOnly: params?.stockableOnly ? 'true' : undefined,
        }),
        'Failed to fetch inventory products',
    );

export const fetchPosProduct = (id: string) =>
    posGet<PosProduct>(`products/${id}`, 'Failed to fetch product');

export const createPosProduct = (body: PosProductInput) =>
    posPost<PosProduct>('products', body, 'Failed to create product');

export const updatePosProduct = (id: string, body: Partial<PosProductInput>) =>
    posPost<PosProduct>(`products/${id}`, body, 'Failed to update product');

export const deletePosProduct = (id: string) =>
    posDelete(`products/${id}`, 'Failed to delete product');

export const fetchDeletedPosProducts = (params: {
    page?: number;
    perPage?: number;
    search?: string;
    categoryId?: string;
    sortBy?: string;
    sortOrder?: string;
}) => posGet<Paginated<PosProduct>>(withQuery('products/deleted', params), 'Failed to fetch deleted products');

export const restorePosProduct = (id: string) =>
    posPost<PosProduct>(`products/${id}/restore`, {}, 'Failed to restore product');

export const hardDeletePosProduct = (id: string) =>
    posDelete(`products/${id}/hard`, 'Failed to permanently delete product');

export const fetchPosProductStockMovements = (id: string) =>
    posGet<PosProductStockMovements>(`products/${id}/stock-movements`, 'Failed to fetch product stock');

export const fetchPosProductStats = (id: string, range: PosStatsRange) =>
    posGet<PosProductStats>(withQuery(`products/${id}/stats`, { ...range }), 'Failed to fetch product stats');

export const fetchPosCatalogStats = (range: PosStatsRange, categoryId?: string, type?: PosProductType) =>
    posGet<PosProductStats>(
        withQuery('products/stats/aggregate', { categoryId, type, ...range }),
        'Failed to fetch product stats',
    );

export const fetchPosProductsStats = (ids: string[], range: PosStatsRange) =>
    posGet<PosProductListStats[]>(
        withQuery('products/stats', { ids: ids.join(','), ...range }),
        'Failed to fetch product stats',
    );

export const fetchPosStockEntries = (id: string) =>
    posGet<PosStockEntry[]>(`products/${id}/stock-entries`, 'Failed to fetch purchases');

export const deletePosStockEntry = (id: string, entryId: string) =>
    posDelete(`products/${id}/stock-entries/${entryId}`, 'Failed to cancel purchase');

export const createPosStockEntry = (
    id: string,
    body: { quantity: number; unitCost: number; supplier?: string; note?: string },
) => posPost<PosStockEntry>(`products/${id}/stock-entries`, body, 'Failed to add purchase');

export const setPosProductStock = (id: string, stock: number) =>
    posPost<PosProduct>(`products/${id}/stock`, { stock }, 'Failed to update stock');

// Sessions

export const fetchCurrentPosSession = () =>
    posGet<PosSession | null>('sessions/current', 'Failed to fetch session');

export const fetchLastClosedPosSession = () =>
    posGet<PosSession | null>('sessions/last-closed', 'Failed to fetch session');

export interface PosSessionsResponse extends Paginated<PosSession> {
    summary?: {
        totalCashCollected: number;
        openSessionsCount?: number;
    };
}

export const fetchPosSessions = (params: {
    page?: number;
    perPage?: number;
    from?: string;
    to?: string;
    sortOrder?: 'asc' | 'desc';
}) =>
    posGet<PosSessionsResponse>(withQuery('sessions/list', params), 'Failed to fetch sessions');

export const openPosSession = (body: { openingCash?: number }) =>
    posPost<PosSession>('sessions/open', body, 'Failed to open session');

export interface PosSettings {
    defaultOpeningCash: number;
    allowCashierOverride: boolean;
    syncDailyIncome: boolean;
}

export const fetchPosSettings = () => posGet<PosSettings>('settings', 'Failed to fetch caisse settings');

export const updatePosSettings = (body: PosSettings) =>
    posPost<PosSettings>('settings', body, 'Failed to save caisse settings');

export interface PresenceRewardTierInput {
    key: string;
    threshold: number;
    rewardKind: 'pass' | 'buvette';
    productId: string;
    label: string;
}

export interface PresenceRewardSettings {
    enabled: boolean;
    stampTiers: PresenceRewardTierInput[];
    monthlyTiers: PresenceRewardTierInput[];
    streakTiers: PresenceRewardTierInput[];
}

export const fetchPresenceRewardSettings = () =>
    posGet<PresenceRewardSettings>('presence-rewards', 'Failed to load presence rewards settings');

export async function updatePresenceRewardSettings(body: PresenceRewardSettings) {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.put('/api/pos/presence-rewards', body, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        throw new ApiError(
            (res.data as { error?: string; message?: string })?.error ||
                (res.data as { message?: string })?.message ||
                'Failed to save presence rewards settings',
            res.status,
        );
    }
    return (res.data as { data: PresenceRewardSettings }).data;
}

export const fetchPosSessionSummary = (id: string) =>
    posGet<PosSessionSummary>(`sessions/${id}/summary`, 'Failed to fetch session summary');

export const closePosSession = (
    id: string,
    body: { countedFloat: number; note?: string },
) => posPost<PosSession>(`sessions/${id}/close`, body, 'Failed to close session');
// Orders

export const fetchPosOrders = (params: {
    page?: number;
    perPage?: number;
    search?: string;
    sessionId?: string;
    creditClientId?: string;
    status?: PosOrderStatus;
    from?: string;
    to?: string;
}) => posGet<Paginated<PosOrder>>(withQuery('orders/list', params), 'Failed to fetch orders');

export const fetchPosOrder = (id: string) =>
    posGet<PosOrderDetail>(`orders/${id}`, 'Failed to fetch order');

/** Products paid fully on client credit become credits instead of a register order. */
export interface PosCreditSaleResult {
    onCredit: true;
    clientId: string;
    count: number;
    total: number;
}

/** A sale that gets no answer within this is reported instead of spinning forever. */
const SALE_TIMEOUT_MS = 30_000;

/** What the cashier needs explained: no answer, or this cart's sale already went through. */
export class PosSaleError extends Error {
    constructor(
        readonly reason: 'no-response' | 'already-recorded',
        readonly orderNumber: number | null = null,
    ) {
        super(reason);
    }
}

export async function createPosOrder(body: PosOrderInput): Promise<PosOrderDetail | PosCreditSaleResult> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    let res;
    try {
        res = await api.post('/api/pos/orders', body, headers, undefined, false, AbortSignal.timeout(SALE_TIMEOUT_MS));
    } catch {
        // Timed out or the connection dropped: the sale may or may not have been saved.
        throw new PosSaleError('no-response');
    }
    if (!isSuccess(res.status)) {
        const data = res.data as { code?: string; orderNumber?: number | null } | undefined;
        if (data?.code === 'SALE_ALREADY_RECORDED') {
            throw new PosSaleError('already-recorded', data.orderNumber ?? null);
        }
        if (res.status >= 500) throw new PosSaleError('no-response');
        throw errorFrom(res, 'Failed to validate order');
    }
    return unwrapData<PosOrderDetail | PosCreditSaleResult>(res.data as { data?: PosOrderDetail | PosCreditSaleResult });
}

export const refundPosOrder = (
    id: string,
    body: { lines: { lineId: string; quantity: number }[]; method: 'CASH' | 'BANK' },
) => posPost<PosOrderDetail>(`orders/${id}/refund`, body, 'Failed to refund order');

// Documents (sale orders and invoices share the same line shape)

export interface DocumentClient extends PosClientRef {
    email: string | null;
    address: string | null;
    taxId: string | null;
    cin: string | null;
}

export interface DocumentLine {
    id: string;
    productId: string | null;
    productName: string;
    description: string | null;
    quantity: Money;
    unitPrice: Money;
    discountPct: Money;
    taxRate: Money;
    subtotal: Money;
    taxAmount: Money;
    total: Money;
}

export interface DocumentLineInput {
    productId: string | null;
    productName: string;
    description: string | null;
    quantity: number;
    unitPrice: number;
    discountPct: number;
    taxRate: number;
}

export function todayInput(): string {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Sale orders

export type SaleOrderStatus = 'DRAFT' | 'SENT' | 'CONFIRMED' | 'CANCELLED';

export interface SaleOrder {
    id: string;
    number: number;
    status: SaleOrderStatus;
    orderDate: string;
    validUntil: string | null;
    confirmedAt: string | null;
    /** Student-space reward orders: when staff handed the items over (null = still to hand over). */
    handedOverAt?: string | null;
    /** Snack-bar orders placed from the app: when the student was told it is ready. */
    readyAt?: string | null;
    note: string | null;
    untaxed: Money;
    taxTotal: Money;
    total: Money;
    amountPaid: Money;
    /** Of the amount paid, what is only a debt on the client's account (the order's own page sends it). */
    onAccount?: number;
    client: DocumentClient;
    salesperson: PosUserRef | null;
    deletedAt?: string | null;
    /** Item names and quantities (the list includes them for captions). */
    lines?: { productName: string; quantity: Money }[];
}

/** Notes the student space puts on its orders: system markers, not text written by staff. */
export const ESPACE_ORDER_NOTES = ['ESPACE_BUVETTE', 'ESPACE_REWARD', 'ESPACE_PRESENCE_REWARD', 'ESPACE_WHEEL_REWARD', 'ESPACE_ROOM'] as const;
export type EspaceOrderNote = (typeof ESPACE_ORDER_NOTES)[number];

export function isEspaceOrderNote(note: string | null | undefined): note is EspaceOrderNote {
    return !!note && (ESPACE_ORDER_NOTES as readonly string[]).includes(note);
}

/** "American, 2 × Panini" from a sale order's lines. */
export function saleOrderItemsLabel(lines: { productName: string; quantity: Money }[] | undefined): string {
    return (lines ?? [])
        .map((line) => {
            const quantity = toAmount(line.quantity);
            return quantity === 1 ? line.productName : `${quantity} × ${line.productName}`;
        })
        .join(', ');
}

export interface SaleOrderDetail extends SaleOrder {
    lines: DocumentLine[];
    invoices: {
        id: string;
        type: InvoiceType;
        status: InvoiceStatus;
        year: number | null;
        sequence: number | null;
        total: Money;
    }[];
}

export interface SaleOrderInput {
    clientId: string;
    validUntil: string | null;
    note: string | null;
    lines: DocumentLineInput[];
}

export const fetchSaleOrders = (params: {
    page?: number;
    perPage?: number;
    search?: string;
    status?: SaleOrderStatus;
    clientId?: string;
    payable?: boolean;
    from?: string;
    to?: string;
    sortBy?: 'date' | 'total';
    sortOrder?: 'asc' | 'desc';
}) =>
    posGet<Paginated<SaleOrder>>(
        withQuery('sale-orders/list', { ...params, payable: params.payable ? 'true' : undefined }),
        'Failed to fetch orders',
    );

export const fetchSaleOrder = (id: string) =>
    posGet<SaleOrderDetail>(`sale-orders/${id}`, 'Failed to fetch order');

export const createSaleOrder = (body: SaleOrderInput) =>
    posPost<SaleOrderDetail>('sale-orders', body, 'Failed to create quotation');

export const updateSaleOrder = (id: string, body: SaleOrderInput) =>
    posPost<SaleOrderDetail>(`sale-orders/${id}`, body, 'Failed to update quotation');

export const confirmSaleOrder = (id: string) =>
    posPost<SaleOrderDetail>(`sale-orders/${id}/confirm`, {}, 'Failed to confirm order');

/** Student-space reward order (paid with points or attendance): staff gave the items. */
export const handOverSaleOrder = (id: string) =>
    posPost<SaleOrderDetail>(`sale-orders/${id}/hand-over`, {}, 'Failed to record the hand-over');

export const markSaleOrderReady = (id: string) =>
    posPost<SaleOrderDetail>(`sale-orders/${id}/ready`, {}, 'Failed to mark the order ready');

export const cancelSaleOrder = (id: string) =>
    posPost<SaleOrderDetail>(`sale-orders/${id}/cancel`, {}, 'Failed to cancel order');

export const createInvoiceFromSaleOrder = (id: string) =>
    posPost<{ id: string }>(`sale-orders/${id}/invoice`, {}, 'Failed to create invoice');

export const deleteSaleOrder = (id: string) =>
    posDelete(`sale-orders/${id}`, 'Failed to delete order');

export const fetchDeletedSaleOrders = (params: {
    page?: number;
    perPage?: number;
    status?: string;
    clientId?: string;
}) => posGet<Paginated<SaleOrder>>(withQuery('sale-orders/deleted', params), 'Failed to fetch deleted orders');

export const restoreSaleOrder = (id: string) =>
    posPost<SaleOrder>(`sale-orders/${id}/restore`, {}, 'Failed to restore order');

export const hardDeleteSaleOrder = (id: string) =>
    posDelete(`sale-orders/${id}/hard`, 'Failed to permanently delete order');

// Invoices

export type InvoiceType = 'INVOICE' | 'CREDIT_NOTE';
export type InvoiceStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';
export type InvoicePaymentState = 'NOT_PAID' | 'PARTIAL' | 'PAID';
export type InvoicePaymentMethod = 'CASH' | 'BANK' | 'CLIENT_ACCOUNT';

export interface Invoice {
    id: string;
    type: InvoiceType;
    status: InvoiceStatus;
    year: number | null;
    sequence: number | null;
    displayNumber: string;
    invoiceDate: string;
    dueDate: string | null;
    note: string | null;
    untaxed: Money;
    taxTotal: Money;
    stampDuty: Money;
    total: Money;
    amountPaid: Money;
    amountDue: number;
    paymentState: InvoicePaymentState;
    client: DocumentClient;
    deletedAt?: string | null;
}

export interface InvoicePayment {
    id: string;
    date: string;
    method: InvoicePaymentMethod;
    amount: Money;
    note: string | null;
    posOrderLineId: string | null;
    createdBy: PosUserRef | null;
}

export interface InvoiceDetail extends Invoice {
    lines: DocumentLine[];
    payments: InvoicePayment[];
    saleOrder: { id: string; number: number } | null;
    subscription: { id: string; number: number } | null;
    reversedInvoice: { id: string; type: InvoiceType; year: number | null; sequence: number | null } | null;
    creditNotes: {
        id: string;
        type: InvoiceType;
        status: InvoiceStatus;
        year: number | null;
        sequence: number | null;
        total: Money;
    }[];
}

export interface InvoiceInput {
    clientId: string;
    invoiceDate: string;
    dueDate: string | null;
    note: string | null;
    withStampDuty: boolean;
    lines: DocumentLineInput[];
}

export function formatInvoiceNumber(type: InvoiceType, year: number | null, sequence: number | null): string {
    if (year === null || sequence === null) return '/';
    return `${type === 'CREDIT_NOTE' ? 'AV' : 'FAC'}/${year}/${String(sequence).padStart(5, '0')}`;
}

/** Totals of every document matching the filters; credit notes are subtracted. */
export interface InvoicesSummary {
    count: number;
    untaxed: number;
    total: number;
    amountPaid: number;
}

export const fetchInvoices = (params: {
    page?: number;
    perPage?: number;
    search?: string;
    type?: InvoiceType;
    status?: InvoiceStatus;
    paymentState?: InvoicePaymentState;
    clientId?: string;
    payable?: boolean;
    dateFrom?: string;
    dateTo?: string;
    sort?: 'newest' | 'oldest' | 'amountDesc' | 'amountAsc';
}) =>
    posGet<Paginated<Invoice> & { summary?: InvoicesSummary }>(
        withQuery('invoices/list', { ...params, payable: params.payable ? 'true' : undefined }),
        'Failed to fetch invoices',
    );

export const fetchInvoice = (id: string) => posGet<InvoiceDetail>(`invoices/${id}`, 'Failed to fetch invoice');

export const createInvoice = (body: InvoiceInput) =>
    posPost<InvoiceDetail>('invoices', body, 'Failed to create invoice');

export const updateInvoice = (id: string, body: InvoiceInput) =>
    posPost<InvoiceDetail>(`invoices/${id}`, body, 'Failed to update invoice');

export const postInvoice = (id: string) =>
    posPost<InvoiceDetail>(`invoices/${id}/post`, {}, 'Failed to post invoice');

export const resetInvoiceToDraft = (id: string) =>
    posPost<InvoiceDetail>(`invoices/${id}/draft`, {}, 'Failed to reset invoice');

export const cancelInvoice = (id: string) =>
    posPost<InvoiceDetail>(`invoices/${id}/cancel`, {}, 'Failed to cancel invoice');

export const createCreditNote = (id: string) =>
    posPost<InvoiceDetail>(`invoices/${id}/credit-note`, {}, 'Failed to create credit note');

export const deleteInvoicePayment = (paymentId: string) =>
    posDelete(`invoices/payments/${paymentId}`, 'Failed to delete payment');

export const deleteInvoice = (id: string) => posDelete(`invoices/${id}`, 'Failed to delete invoice');

export const fetchDeletedInvoices = (params: {
    page?: number;
    perPage?: number;
    type?: string;
    status?: string;
    clientId?: string;
}) => posGet<Paginated<Invoice>>(withQuery('invoices/deleted', params), 'Failed to fetch deleted invoices');

export const restoreInvoice = (id: string) =>
    posPost<Invoice>(`invoices/${id}/restore`, {}, 'Failed to restore invoice');

export const hardDeleteInvoice = (id: string) =>
    posDelete(`invoices/${id}/hard`, 'Failed to permanently delete invoice');

// Subscriptions (coworking)

export type SubscriptionUnit = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';
export type SubscriptionStatus = 'DRAFT' | 'ACTIVE' | 'CANCELLED';
export type SubscriptionState = 'running' | 'expiring' | 'expired';
/** Status shown to users: active subscriptions are split by their period. */
export type SubscriptionDisplayStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'CANCELLED';

export type DiscountType = 'PERCENT' | 'AMOUNT';

export const SUBSCRIPTION_EXPIRING_DAYS = 7;

export interface Subscription {
    id: string;
    number: number;
    cardToken: string;
    status: SubscriptionStatus;
    productId: string | null;
    productName: string;
    duration: number;
    unit: SubscriptionUnit;
    startDate: string;
    endDate: string;
    unitPrice: Money;
    discountType: DiscountType;
    discountPct: Money;
    discountAmount: Money;
    subtotal: Money;
    total: Money;
    amountPaid: Money;
    note: string | null;
    activatedAt: string | null;
    remindedAt?: string | null;
    client: DocumentClient;
    deletedAt?: string | null;
    /** Only in the `current` and `ended` lists: the follow-up membership, once renewed. */
    renewal?: { id?: string; number?: number; status?: SubscriptionStatus } | null;
}

/** One-day library passes (demi-journée / journée complet) — not multi-day abonnements. */
export function isDayPass(subscription: Pick<Subscription, 'duration' | 'unit'>): boolean {
    return subscription.duration === 1 && subscription.unit === 'DAY';
}

export interface SubscriptionDetail extends Subscription {
    createdBy: PosUserRef | null;
    renewedFrom: { id: string; number: number } | null;
    renewal: { id: string; number: number } | null;
    invoices: {
        id: string;
        type: InvoiceType;
        status: InvoiceStatus;
        year: number | null;
        sequence: number | null;
        total: Money;
        amountPaid: Money;
    }[];
}

export interface SubscriptionInput {
    clientId: string;
    productId: string;
    startDate: string;
    unitPrice: number;
    discountType: DiscountType;
    discountPct: number;
    discountAmount: number;
    note: string | null;
}

/** Matches the backend: day passes are numbered above this and shown as P#####. */
const DAY_PASS_NUMBER_BASE = 9_000_000;

export function formatSubscriptionNumber(value: number): string {
    if (value >= DAY_PASS_NUMBER_BASE) {
        return `P${String(value - DAY_PASS_NUMBER_BASE).padStart(5, '0')}`;
    }
    return `S${String(value).padStart(5, '0')}`;
}

function addUtcDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return result;
}

/** Mirrors the backend: last day (inclusive) of a period starting on `startDate` (YYYY-MM-DD). */
export function subscriptionEndDate(startDate: string, duration: number, unit: SubscriptionUnit): string {
    const start = new Date(`${startDate}T00:00:00Z`);
    if (Number.isNaN(start.getTime())) return '';
    if (unit === 'DAY' || unit === 'WEEK') {
        return toDateInput(addUtcDays(start, duration * (unit === 'WEEK' ? 7 : 1) - 1));
    }
    const months = unit === 'YEAR' ? duration * 12 : duration;
    const target = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(start.getUTCDate(), lastDay));
    return toDateInput(addUtcDays(target, -1));
}

export function subscriptionDisplayStatus(
    subscription: Pick<Subscription, 'status' | 'endDate' | 'duration' | 'unit'>,
): SubscriptionDisplayStatus {
    if (subscription.status === 'CANCELLED') return 'CANCELLED';
    if (subscription.status === 'DRAFT') return 'DRAFT';
    const today = todayInput();
    const end = toDateInput(subscription.endDate);
    if (end < today) return 'EXPIRED';
    // A 1-day pass ends today by design — never show "expires soon".
    if (isDayPass(subscription)) return 'ACTIVE';
    const limit = toDateInput(addUtcDays(new Date(`${today}T00:00:00Z`), SUBSCRIPTION_EXPIRING_DAYS));
    return end <= limit ? 'EXPIRING' : 'ACTIVE';
}

export const fetchSubscriptions = (params: {
    page?: number;
    perPage?: number;
    search?: string;
    status?: SubscriptionStatus;
    state?: SubscriptionState;
    clientId?: string;
    payable?: boolean;
    /** Memberships in progress today, the first to end first. */
    current?: boolean;
    /** Memberships that have ended, the latest to end first. */
    ended?: boolean;
    /** Start date range. */
    dateFrom?: string;
    dateTo?: string;
    sort?: 'newest' | 'oldest' | 'amountDesc' | 'amountAsc';
}) =>
    posGet<Paginated<Subscription>>(
        withQuery('subscriptions/list', {
            ...params,
            payable: params.payable ? 'true' : undefined,
            current: params.current ? 'true' : undefined,
            ended: params.ended ? 'true' : undefined,
        }),
        'Failed to fetch subscriptions',
    );

/** Redeem a student pass-request QR scanned at the till (HID keyboard wedge). */
export const claimPassQr = (token: string) =>
    posPost<{
        id: string;
        number: string;
        label: string;
        caption: string;
        client: PosClientRef;
        total: number;
        amountPaid: number;
        isReward: boolean;
    }>('subscriptions/claim', { token }, 'Failed to redeem pass QR');

/** Scan home membership QR → validate access and record today’s pointage. */
export const checkInMembershipCard = (token: string) =>
    posPost<{
        subscriptionId: string;
        number: string;
        productName: string;
        client: PosClientRef;
        recorded: boolean;
        alreadyCheckedIn: boolean;
        earnsPresence: boolean;
        /** Days after today; 0 is the last day. */
        daysLeft: number;
    }>('subscriptions/check-in', { token }, 'Failed to check in membership card');

export interface SubscriptionSummary {
    all: number;
    running: number;
    expiring: number;
    expired: number;
}

export const fetchSubscriptionSummary = () =>
    posGet<SubscriptionSummary>('subscriptions/summary', 'Failed to fetch subscription summary');

export interface SubscriptionAnalyticsQuery {
    startDate?: string;
    endDate?: string;
    productId?: string;
    interval?: 'day' | 'month';
}

export interface SubscriptionAnalyticsSummary {
    totalSubscriptions: number;
    activeSubscriptions: number;
    expiringSubscriptions: number;
    expiredSubscriptions: number;
    cancelledSubscriptions: number;
    totalRevenue: number;
    totalPaid: number;
    averageValue: number;
    renewalsCount: number;
    renewalRate: number;
}

export interface SubscriptionTrendItem {
    date: string;
    label: string;
    newCount: number;
    renewalsCount: number;
    totalCount: number;
    revenue: number;
}

export interface SubscriptionPlanBreakdown {
    productId: string | null;
    productName: string;
    duration: number;
    unit: string;
    subscriptionsCount: number;
    activeCount: number;
    revenue: number;
    percentageOfRevenue: number;
    percentageOfCount: number;
}

export interface TopSubscriberItem {
    clientId: string;
    clientName: string;
    clientEmail: string | null;
    clientPhone: string | null;
    subscriptionsCount: number;
    activeCount: number;
    totalSpent: number;
    latestPlanName: string;
    latestStatus: string;
    latestEndDate: string;
}

export interface SubscriptionAnalyticsResponse {
    timeframe: {
        startDate: string | null;
        endDate: string | null;
        productId: string | null;
    };
    summary: SubscriptionAnalyticsSummary;
    trends: SubscriptionTrendItem[];
    planBreakdown: SubscriptionPlanBreakdown[];
    topSubscribers: TopSubscriberItem[];
}

export const fetchSubscriptionAnalytics = (params?: SubscriptionAnalyticsQuery) =>
    posGet<SubscriptionAnalyticsResponse>(
        withQuery('subscriptions/analytics', (params ?? {}) as Record<string, string | number | boolean | undefined>),
        'Failed to fetch subscription analytics',
    );

export const fetchSubscription = (id: string) =>
    posGet<SubscriptionDetail>(`subscriptions/${id}`, 'Failed to fetch subscription');

export const createSubscription = (body: SubscriptionInput) =>
    posPost<SubscriptionDetail>('subscriptions', body, 'Failed to create subscription');

export const updateSubscription = (id: string, body: SubscriptionInput) =>
    posPost<SubscriptionDetail>(`subscriptions/${id}`, body, 'Failed to update subscription');

export const activateSubscription = (id: string) =>
    posPost<SubscriptionDetail>(`subscriptions/${id}/activate`, {}, 'Failed to activate subscription');

export const cancelSubscription = (id: string) =>
    posPost<SubscriptionDetail>(`subscriptions/${id}/cancel`, {}, 'Failed to cancel subscription');

export const renewSubscription = (id: string, startDate: string) =>
    posPost<SubscriptionDetail>(`subscriptions/${id}/renew`, { startDate }, 'Failed to renew subscription');

export const deleteSubscription = (id: string) =>
    posDelete(`subscriptions/${id}`, 'Failed to delete subscription');

export const fetchDeletedSubscriptions = (params: {
    page?: number;
    perPage?: number;
    status?: string;
    clientId?: string;
}) => posGet<Paginated<Subscription>>(withQuery('subscriptions/deleted', params), 'Failed to fetch deleted subscriptions');

export const restoreSubscription = (id: string) =>
    posPost<Subscription>(`subscriptions/${id}/restore`, {}, 'Failed to restore subscription');

export const hardDeleteSubscription = (id: string) =>
    posDelete(`subscriptions/${id}/hard`, 'Failed to permanently delete subscription');

export const remindSubscription = (id: string) =>
    posPost<{ success: boolean; email: string; clientName: string; remindedAt?: string }>(
        `subscriptions/${id}/remind`,
        {},
        "Échec de l'envoi du rappel d'abonnement",
    );

export type SubscriptionCardState = 'DRAFT' | 'CANCELLED' | 'UPCOMING' | 'VALID' | 'EXPIRED';

export interface SubscriptionCard {
    number: number;
    status: SubscriptionStatus;
    state: SubscriptionCardState;
    productName: string;
    duration: number;
    unit: SubscriptionUnit;
    startDate: string;
    endDate: string;
    client: { firstName: string; lastName: string };
}

/** Absolute link encoded in the member card QR code: it returns the card as a PNG image. */
export function subscriptionCardUrl(cardToken: string): string {
    return `${window.location.origin}/api/public/subscription-cards/${cardToken}`;
}

/** Digipos-friendly home / printed membership QR (short, not a full URL). */
export const MEMBERSHIP_CARD_QR_PREFIX = 'BS-CARD:';

export function membershipCardQrPayload(cardToken: string): string {
    return `${MEMBERSHIP_CARD_QR_PREFIX}${cardToken}`;
}

// Company info printed on documents

export const COMPANY = {
    name: 'Biblio Squad',
    addressLine: 'Route mahdia km 5.5 sakiet eddaier',
    city: 'SFAX 3011',
    country: 'Tunisie',
    phone: '90606616',
    email: 'contact@bibliosquad.com',
    website: 'https://bibliosquad.com',
    taxId: null as string | null,
    logoUrl: '/company-logo.png',
    instagramUrl: 'https://www.instagram.com/squadbiblio/?hl=en' as string | null,
    facebookUrl: 'https://www.facebook.com/profile.php?id=61561194826952' as string | null,
    footerNote: null as string | null,
};

/** Must match `STAMP_DUTY` in the backend `pos.utils.ts`. */
export const STAMP_DUTY = 1;

// Reports

export interface SalesDetailsReport {
    from: string;
    to: string;
    session: { id: string; number: number } | null;
    ordersCount: number;
    products: { name: string; quantity: number; unitPrice: number; discountPct: number; total: number }[];
    payments: { method: PosPaymentMethod; total: number }[];
    taxes: { rate: number; base: number; tax: number }[];
    total: number;
}

export const fetchSalesDetails = (params: { from?: string; to?: string; sessionId?: string }) =>
    posGet<SalesDetailsReport>(withQuery('reports/sales-details', params), 'Failed to fetch report');
