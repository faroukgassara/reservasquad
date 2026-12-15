import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

// Mirrors backend/src/component/opening-calendar (rules + service).

export type TimeRange = { opens: string; closes: string };
/** 7 days, Monday first. An empty day is closed. */
export type WeekHours = TimeRange[][];

export const SCHEDULE_COLORS = ['slate', 'sky', 'emerald', 'amber', 'violet', 'rose', 'orange', 'red'] as const;
export type ScheduleColor = (typeof SCHEDULE_COLORS)[number];

export interface ScheduleDef {
    id: string;
    name: string;
    color: ScheduleColor;
    week: WeekHours;
    isDefault: boolean;
}

export interface DayRow {
    date: string;
    scheduleId: string;
    note: string | null;
}

export interface ResolvedDate {
    date: string;
    weekday: number;
    scheduleId: string;
    note: string | null;
    ranges: TimeRange[];
    closed: boolean;
}

export interface StudentCalendarView {
    configured: boolean;
    today: ResolvedDate | null;
    /** The stretch today belongs to; null when today is the plain default. */
    period: { scheduleId: string; note: string | null; startDate: string; endDate: string; scheduleName: string; closed: boolean } | null;
    /** A different schedule or note starting within the next 3 days. */
    nextChange: (ResolvedDate & { scheduleName: string }) | null;
    /** When today is closed: the first later date with opening hours. */
    nextOpen: ResolvedDate | null;
    days: ResolvedDate[];
    schedules: ScheduleDef[];
}

export interface ScheduleInput {
    name: string;
    color: ScheduleColor;
    week: WeekHours;
}

/**
 * Literal classes per palette key (Tailwind needs them written out). Translucent fills read on
 * both the light and dark themes.
 */
export const SCHEDULE_COLOR_CLASSES: Record<ScheduleColor, { cell: string; dot: string; chip: string }> = {
    slate: { cell: 'bg-slate-500/10 border-slate-500/30', dot: 'bg-slate-500', chip: 'bg-slate-500/10 ring-slate-500/30' },
    sky: { cell: 'bg-sky-500/15 border-sky-500/40', dot: 'bg-sky-500', chip: 'bg-sky-500/15 ring-sky-500/40' },
    emerald: { cell: 'bg-emerald-500/15 border-emerald-500/40', dot: 'bg-emerald-500', chip: 'bg-emerald-500/15 ring-emerald-500/40' },
    amber: { cell: 'bg-amber-500/15 border-amber-500/40', dot: 'bg-amber-500', chip: 'bg-amber-500/15 ring-amber-500/40' },
    violet: { cell: 'bg-violet-500/15 border-violet-500/40', dot: 'bg-violet-500', chip: 'bg-violet-500/15 ring-violet-500/40' },
    rose: { cell: 'bg-rose-500/15 border-rose-500/40', dot: 'bg-rose-500', chip: 'bg-rose-500/15 ring-rose-500/40' },
    orange: { cell: 'bg-orange-500/15 border-orange-500/40', dot: 'bg-orange-500', chip: 'bg-orange-500/15 ring-orange-500/40' },
    red: { cell: 'bg-red-500/15 border-red-500/40', dot: 'bg-red-500', chip: 'bg-red-500/15 ring-red-500/40' },
};

export const OPENING_STUDENT_KEY = ['opening-calendar', 'student'] as const;
export const OPENING_SCHEDULES_KEY = ['opening-calendar', 'schedules'] as const;
export const OPENING_DAYS_KEY = ['opening-calendar', 'days'] as const;

function unwrap<T>(res: { status: number; data: unknown }, fallback: string): T {
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        const body = res.data as { error?: string; message?: string | string[] };
        const detail = Array.isArray(body?.message) ? body.message.join(' · ') : body?.message;
        throw new ApiError(detail || body?.error || fallback, res.status);
    }
    return (res.data as { data: T }).data;
}

const authHeaders = () => CommonFunction.createHeaders({ withToken: true });
const range = (from: string, to: string) => `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
const ADMIN = '/api/pos/opening-calendar';

export const fetchStudentCalendar = async (from: string, to: string) =>
    unwrap<StudentCalendarView>(
        await api.get(`/api/student/opening-calendar?${range(from, to)}`, await authHeaders()),
        'Failed to load the opening hours',
    );

export const fetchSchedules = async () =>
    unwrap<ScheduleDef[]>(await api.get(`${ADMIN}/schedules`, await authHeaders()), 'Failed to load the schedules');

export const createSchedule = async (input: ScheduleInput) =>
    unwrap<ScheduleDef>(await api.post(`${ADMIN}/schedules`, input, await authHeaders()), 'Failed to save the schedule');

export const updateSchedule = async (id: string, input: ScheduleInput) =>
    unwrap<ScheduleDef>(
        await api.put(`${ADMIN}/schedules/${encodeURIComponent(id)}`, input, await authHeaders()),
        'Failed to save the schedule',
    );

export const deleteSchedule = async (id: string) =>
    unwrap<{ removedDays: number }>(
        await api.delete(`${ADMIN}/schedules/${encodeURIComponent(id)}`, undefined, await authHeaders()),
        'Failed to delete the schedule',
    );

export const fetchScheduleDaysCount = async (id: string) =>
    unwrap<{ count: number }>(
        await api.get(`${ADMIN}/schedules/${encodeURIComponent(id)}/days-count`, await authHeaders()),
        'Failed to count the days',
    );

export const fetchDays = async (from: string, to: string) =>
    unwrap<{ days: DayRow[]; reservationCounts: Record<string, number> }>(
        await api.get(`${ADMIN}/days?${range(from, to)}`, await authHeaders()),
        'Failed to load the calendar',
    );

export const applyDays = async (body: { from: string; to: string; scheduleId: string | null; note: string | null }) =>
    unwrap<DayRow[]>(await api.put(`${ADMIN}/days`, body, await authHeaders()), 'Failed to update the calendar');

/** "10:00–17:00 · 21:00–01:00". Word joiners keep a range on one line. */
export const formatRanges = (ranges: TimeRange[]) => ranges.map((r) => `${r.opens}\u2060–\u2060${r.closes}`).join(' · ');

/** Hours placed inside a translated sentence: kept left-to-right, also in Arabic. */
export const ltrHours = (ranges: TimeRange[]) => `\u2066${formatRanges(ranges)}\u2069`;

/** Calendar-day key ("YYYY-MM-DD") read as a local date, so formatting never shifts the day. */
export const dateFromKey = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
};

/** Local date → "YYYY-MM-DD". */
export const keyFromDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** First and last day keys of the month of `month`. */
export const monthRange = (month: Date) => ({
    from: keyFromDate(new Date(month.getFullYear(), month.getMonth(), 1)),
    to: keyFromDate(new Date(month.getFullYear(), month.getMonth() + 1, 0)),
});

/** Today in Tunis as "YYYY-MM-DD", whatever the device's time zone. */
export const tunisTodayKey = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(),
    );
