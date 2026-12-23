import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export type IncomeLineType = 'CHARGE' | 'INVESTMENT' | 'ECOFACTURE' | 'FAROUK' | 'MAJDI';

export const INCOME_LINE_TYPES: IncomeLineType[] = [
    'CHARGE',
    'INVESTMENT',
    'ECOFACTURE',
    'FAROUK',
    'MAJDI',
];

export function isIncomeLineType(value: unknown): value is IncomeLineType {
    return INCOME_LINE_TYPES.includes(value as IncomeLineType);
}

export interface DailyIncomeRecord {
    id: string;
    date: string;
    totalIncome: number | string;
    savings: number | string;
    benefits: number | string;
    savingsForCharges: number | string;
    notes: string | null;
    posSession: { number: number } | null;
    createdAt: string;
    updatedAt: string;
    charges?: number;
    investments?: number;
    chargesInvestment?: number;
}

export interface ChargeCategory {
    id: string;
    name: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface IncomeLineRecord {
    id: string;
    date: string;
    type: IncomeLineType;
    description: string | null;
    categoryId: string | null;
    category?: Pick<ChargeCategory, 'id' | 'name'> | null;
    amount: number | string;
    createdAt: string;
    updatedAt: string;
}

export interface DailyIncomeMonthList {
    year: number;
    month: number;
    data: DailyIncomeRecord[];
}

export interface IncomeLinesMonthList {
    year: number;
    month: number;
    data: IncomeLineRecord[];
}

export interface DailyIncomeSummary {
    year: number;
    month: number;
    totalIncome: number;
    totalCharges: number;
    totalInvestments: number;
    totalSavings: number;
    totalBenefits: number;
    totalFarouk: number;
    totalMajdi: number;
    totalSavingsForCharges: number;
    totalEcofactureExpenses?: number;
    netBalance: number;
    previousMonthRest: number;
}

function unwrapData<T>(raw: { data?: T } | T): T {
    if (raw && typeof raw === 'object' && 'data' in raw) {
        return (raw as { data: T }).data;
    }
    return raw as T;
}

export { formatMoney } from '@/lib/format';

export function toDateInputValue(isoOrDate: string): string {
    if (!isoOrDate) return '';
    return isoOrDate.slice(0, 10);
}

export type DailyIncomeScope = 'month' | 'all';

export interface DailyIncomePeriod {
    year: number;
    month: number;
    scope?: DailyIncomeScope;
}

function periodSearchParams(params: DailyIncomePeriod): URLSearchParams {
    if (params.scope === 'all') return new URLSearchParams({ scope: 'all' });
    return new URLSearchParams({
        year: String(params.year),
        month: String(params.month),
    });
}

export async function fetchDailyIncomes(params: DailyIncomePeriod): Promise<DailyIncomeMonthList> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = periodSearchParams(params);
    const res = await api.get(`/api/daily-income?${sp.toString()}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch daily income', res.status);
    return unwrapData<DailyIncomeMonthList>(res.data as { data?: DailyIncomeMonthList });
}

export async function fetchDailyIncomeSummary(
    params: DailyIncomePeriod,
): Promise<DailyIncomeSummary> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = periodSearchParams(params);
    const res = await api.get(`/api/daily-income/summary?${sp.toString()}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch summary', res.status);
    return unwrapData<DailyIncomeSummary>(res.data as { data?: DailyIncomeSummary });
}

/** What one till session already wrote in the daily income, or will write when it closes (no amount yet). */
export interface TillIncome {
    number: number;
    /** Days in Tunis, "2026-12-23". */
    from: string;
    to: string | null;
    amount: number | null;
}

export async function fetchTillIncome(date: string): Promise<TillIncome[]> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get(`/api/daily-income/till?${new URLSearchParams({ date })}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch the till income', res.status);
    return unwrapData<TillIncome[]>(res.data as { data?: TillIncome[] });
}

/** The month up to its last income, and the same days of an earlier one. Days such as "2026-12-20". */
export interface MonthComparison {
    until: string;
    income: number;
    /** The same days last year, or of the month before. Null when there is nothing to compare with. */
    before: { from: string; until: string; income: number } | null;
}

/** Null before the first income of the month. */
export async function fetchMonthComparison(): Promise<MonthComparison | null> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/daily-income/month-comparison', headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to compare the month', res.status);
    return unwrapData<MonthComparison | null>(res.data as { data?: MonthComparison | null });
}

export async function fetchIncomeTrend(params: { months?: number }): Promise<DailyIncomeSummary[]> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = new URLSearchParams();
    if (params.months) sp.set('months', String(params.months));
    const q = sp.toString();
    const path = q ? `/api/daily-income/trend?${q}` : '/api/daily-income/trend';
    const res = await api.get(path, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch income trend', res.status);
    return unwrapData<DailyIncomeSummary[]>(res.data as { data?: DailyIncomeSummary[] });
}

export async function setPreviousMonthRest(body: {
    year: number;
    month: number;
    amount: number;
}): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/daily-income/previous-month-rest', body, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to save previous month rest', res.status);
}

export async function createDailyIncome(body: {
    date: string;
    totalIncome: number;
    notes?: string;
}): Promise<DailyIncomeRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/daily-income', body, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        throw new ApiError('Failed to create daily income', res.status);
    }
    return unwrapData<DailyIncomeRecord>(res.data as { data?: DailyIncomeRecord });
}

export async function updateDailyIncome(
    id: string,
    body: Partial<{ date: string; totalIncome: number; notes: string }>,
): Promise<DailyIncomeRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/daily-income/${id}`, body, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update daily income', res.status);
    return unwrapData<DailyIncomeRecord>(res.data as { data?: DailyIncomeRecord });
}

export async function deleteDailyIncome(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/daily-income/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to delete daily income', res.status);
}

export async function fetchIncomeLines(
    params: DailyIncomePeriod & { type?: IncomeLineType; categoryId?: string },
): Promise<IncomeLinesMonthList> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const sp = periodSearchParams(params);
    if (params.type) sp.set('type', params.type);
    if (params.categoryId) sp.set('categoryId', params.categoryId);
    const res = await api.get(`/api/daily-income/lines?${sp.toString()}`, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch income lines', res.status);
    return unwrapData<IncomeLinesMonthList>(res.data as { data?: IncomeLinesMonthList });
}

export async function createIncomeLine(body: {
    date: string;
    type: IncomeLineType;
    description?: string | null;
    categoryId?: string | null;
    amount: number;
}): Promise<IncomeLineRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/daily-income/lines', body, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        throw new ApiError('Failed to create income line', res.status);
    }
    return unwrapData<IncomeLineRecord>(res.data as { data?: IncomeLineRecord });
}

export async function updateIncomeLine(
    id: string,
    body: Partial<{
        date: string;
        type: IncomeLineType;
        description: string | null;
        categoryId: string | null;
        amount: number;
    }>,
): Promise<IncomeLineRecord> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/daily-income/lines/${id}`, body, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update income line', res.status);
    return unwrapData<IncomeLineRecord>(res.data as { data?: IncomeLineRecord });
}

export async function fetchChargeCategories(): Promise<ChargeCategory[]> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/daily-income/charge-categories', headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch charge categories', res.status);
    return unwrapData<ChargeCategory[]>(res.data as { data?: ChargeCategory[] });
}

export async function createChargeCategory(body: { name: string }): Promise<ChargeCategory> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post('/api/daily-income/charge-categories', body, headers);
    if (res.status !== HttpStatus.SuccessCreated && res.status !== HttpStatus.SuccessOK) {
        throw new ApiError('Failed to create charge category', res.status);
    }
    return unwrapData<ChargeCategory>(res.data as { data?: ChargeCategory });
}

export async function updateChargeCategory(
    id: string,
    body: { name: string },
): Promise<ChargeCategory> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.post(`/api/daily-income/charge-categories/${id}`, body, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to update charge category', res.status);
    return unwrapData<ChargeCategory>(res.data as { data?: ChargeCategory });
}

export async function deleteChargeCategory(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/daily-income/charge-categories/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to delete charge category', res.status);
}

export async function deleteIncomeLine(id: string): Promise<void> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.delete(`/api/daily-income/lines/${id}`, {}, headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to delete income line', res.status);
}


export interface DailyIncomeSettings {
    chargesPercentage: number;
    savingsPercentage: number;
    benefitsPercentage: number;
    savingsForChargesPercentage: number;
    updatedAt?: string;
}

export interface UpdateDailyIncomeSettingsInput {
    chargesPercentage: number;
    savingsPercentage: number;
    benefitsPercentage: number;
    savingsForChargesPercentage: number;
}

export async function fetchDailyIncomeSettings(): Promise<DailyIncomeSettings> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.get('/api/daily-income/settings', headers);
    if (res.status !== HttpStatus.SuccessOK) throw new ApiError('Failed to fetch daily income settings', res.status);
    return unwrapData<DailyIncomeSettings>(res.data as { data?: DailyIncomeSettings });
}

export async function updateDailyIncomeSettings(
    body: UpdateDailyIncomeSettingsInput,
): Promise<DailyIncomeSettings> {
    const headers = await CommonFunction.createHeaders({ withToken: true });
    const res = await api.put('/api/daily-income/settings', body, headers);
    if (res.status !== HttpStatus.SuccessOK) {
        const bodyRes = res.data as { message?: string | string[]; error?: string } | undefined;
        const msg = Array.isArray(bodyRes?.message) ? bodyRes.message[0] : bodyRes?.message;
        throw new ApiError(msg || bodyRes?.error || 'Failed to update daily income settings', res.status);
    }
    return unwrapData<DailyIncomeSettings>(res.data as { data?: DailyIncomeSettings });
}
