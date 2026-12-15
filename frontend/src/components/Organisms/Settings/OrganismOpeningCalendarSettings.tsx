'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import RefreshOverlay from '@/components/Primitives/RefreshOverlay/RefreshOverlay';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import OpeningMonthGrid, { type OpeningDayInfo } from '@/components/Organisms/OpeningCalendar/OpeningMonthGrid';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import {
    applyDays,
    createSchedule,
    dateFromKey,
    deleteSchedule,
    fetchDays,
    fetchScheduleDaysCount,
    fetchSchedules,
    monthRange,
    OPENING_DAYS_KEY,
    OPENING_SCHEDULES_KEY,
    OPENING_STUDENT_KEY,
    SCHEDULE_COLOR_CLASSES,
    SCHEDULE_COLORS,
    tunisTodayKey,
    updateSchedule,
    type DayRow,
    type ScheduleDef,
} from '@/lib/opening-calendar-api';
import OpeningApplyPanel, { type DateSelection } from './OpeningApplyPanel';
import OpeningScheduleEditor, { cloneWeek, scheduleProblem, useWeekdayName, type ScheduleDraft } from './OpeningScheduleEditor';

type DirtyReport = (dirty: boolean) => void;
type MonthStep = -1 | 1 | 'today';
interface DragState {
    downKey: string | null;
    dragged: boolean;
}
const newDragState = (): DragState => ({ downKey: null, dragged: false });

export interface OpeningCalendarActions {
    saveSchedule: (draft: ScheduleDraft) => Promise<ScheduleDef>;
    deleteSchedule: (id: string) => Promise<{ removedDays: number }>;
    countScheduleDays: (id: string) => Promise<number>;
    applyDays: (body: { from: string; to: string; scheduleId: string | null; note: string | null }) => Promise<void>;
}

interface IOpeningCalendarSettingsView {
    schedules: ScheduleDef[];
    /** Colored dates of the shown month. */
    days: DayRow[];
    month: Date;
    todayKey: string;
    onMonthChange: (step: MonthStep) => void;
    selection: DateSelection | null;
    onSelectionChange: (selection: DateSelection | null) => void;
    /** Bookings per date of the selection; undefined while loading. */
    selectionReservationCounts?: Record<string, number>;
    loadingMonth?: boolean;
    actions: OpeningCalendarActions;
    onDirtyChange: DirtyReport;
}

const weekdayOf = (key: string) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;
const ordered = (a: string, b: string): DateSelection => (a <= b ? { from: a, to: b } : { from: b, to: a });

function Panel({ title, hint, action, children }: Readonly<{ title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }>) {
    return (
        <section className="rounded-2xl border border-gray-200 bg-white">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                    <h2 className="text-sm font-bold text-gray-900">{title}</h2>
                    {hint ? <p className="mt-0.5 text-xs text-gray-500">{hint}</p> : null}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

function Swatch({ schedule }: Readonly<{ schedule: ScheduleDef }>) {
    const fill = schedule.isDefault ? 'border border-gray-300 bg-white' : SCHEDULE_COLOR_CLASSES[schedule.color].dot;
    return <span aria-hidden className={`size-3 shrink-0 rounded ${fill}`} />;
}

/** Presentational tab, also used by previews: schedules on one side, the colored calendar on the other. */
export function OpeningCalendarSettingsView({
    schedules,
    days,
    month,
    todayKey,
    onMonthChange,
    selection,
    onSelectionChange,
    selectionReservationCounts,
    loadingMonth = false,
    actions,
    onDirtyChange,
}: Readonly<IOpeningCalendarSettingsView>) {
    const t = useTranslations('settings.hours');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const dayName = useWeekdayName();
    const { openToast } = useToast();
    const [editing, setEditing] = useState<ScheduleDraft | null>(null);
    const [saving, setSaving] = useState(false);
    const [counting, setCounting] = useState(false);
    const [applying, setApplying] = useState<'apply' | 'reset' | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<{ schedule: ScheduleDef; count: number } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const fallback = schedules.find((s) => s.isDefault) ?? schedules[0];
    const scheduleOf = useMemo(() => new Map(schedules.map((s) => [s.id, s])), [schedules]);
    const rowOf = useMemo(() => new Map(days.map((row) => [row.date, row])), [days]);
    const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);

    const fail = (error: unknown) =>
        openToast(tCommon('error'), error instanceof Error && error.message ? error.message : tCommon('error'), { type: EToastType.ERROR });
    const done = (message: string) => openToast(tCommon('success'), message, { type: EToastType.SUCCESS });

    const dayInfo = (key: string): OpeningDayInfo => {
        const row = rowOf.get(key);
        const schedule = (row && scheduleOf.get(row.scheduleId)) || fallback;
        if (!schedule) return { color: null, note: null, closed: false };
        return {
            color: schedule.isDefault ? null : schedule.color,
            note: row?.note ?? null,
            closed: schedule.week[weekdayOf(key)].length === 0,
        };
    };

    // Range selection: drag with the mouse, or tap the first day then the last (shift-click works too).
    const anchor = useRef<{ key: string; open: boolean } | null>(null);
    const dragRef = useRef<DragState>(newDragState());
    const drag = () => (dragRef.current ??= newDragState());
    useEffect(() => {
        const stop = () => {
            drag().downKey = null;
        };
        window.addEventListener('pointerup', stop);
        return () => window.removeEventListener('pointerup', stop);
    }, []);
    const onDayPointerDown = (key: string, event: React.PointerEvent) => {
        dragRef.current = { downKey: event.pointerType === 'mouse' && event.button === 0 ? key : null, dragged: false };
    };
    const onDayPointerEnter = (key: string) => {
        const { downKey } = drag();
        if (!downKey || key === downKey) return;
        drag().dragged = true;
        anchor.current = { key: downKey, open: false };
        onSelectionChange(ordered(downKey, key));
    };
    const onDayClick = (key: string, event: React.MouseEvent) => {
        if (drag().dragged) {
            drag().dragged = false;
            return;
        }
        const current = anchor.current;
        if (current && (current.open || event.shiftKey) && current.key !== key) {
            anchor.current = { key: current.key, open: false };
            onSelectionChange(ordered(current.key, key));
            return;
        }
        anchor.current = { key, open: true };
        onSelectionChange({ from: key, to: key });
    };
    const clearSelection = () => {
        anchor.current = null;
        onSelectionChange(null);
    };

    const startNew = () => {
        const used = new Set(schedules.map((s) => s.color));
        const color = SCHEDULE_COLORS.find((c) => !used.has(c)) ?? 'sky';
        setEditing({ name: '', color, week: cloneWeek(fallback?.week ?? Array.from({ length: 7 }, () => [])) });
    };

    const save = async (draft: ScheduleDraft) => {
        const problem = scheduleProblem(draft, t, dayName);
        if (problem) {
            openToast(tCommon('error'), problem, { type: EToastType.ERROR });
            return;
        }
        setSaving(true);
        try {
            await actions.saveSchedule(draft);
            done(t('scheduleSaved'));
            setEditing(null);
        } catch (error) {
            fail(error);
        } finally {
            setSaving(false);
        }
    };

    const askDelete = async (schedule: ScheduleDef) => {
        setCounting(true);
        try {
            setConfirmDelete({ schedule, count: await actions.countScheduleDays(schedule.id) });
        } catch (error) {
            fail(error);
        } finally {
            setCounting(false);
        }
    };

    const confirmDeletion = async () => {
        if (!confirmDelete) return;
        setDeleting(true);
        try {
            await actions.deleteSchedule(confirmDelete.schedule.id);
            done(t('scheduleDeleted'));
            setConfirmDelete(null);
            setEditing(null);
        } catch (error) {
            fail(error);
        } finally {
            setDeleting(false);
        }
    };

    const apply = async (scheduleId: string | null, note: string | null) => {
        if (!selection) return;
        setApplying(scheduleId ? 'apply' : 'reset');
        try {
            await actions.applyDays({ ...selection, scheduleId, note });
            done(scheduleId ? t('applied') : t('resetDone'));
            clearSelection();
        } catch (error) {
            fail(error);
        } finally {
            setApplying(null);
        }
    };

    const editingSchedule = editing?.id ? scheduleOf.get(editing.id) : undefined;
    const navButton = (step: -1 | 1, label: string, icon: IconComponentsEnum) => (
        <button
            type="button"
            onClick={() => onMonthChange(step)}
            aria-label={label}
            className="flex size-9 items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-50"
        >
            <Icon name={icon} size={ESize.sm} color="text-gray-700" className="rtl:rotate-180" />
        </button>
    );

    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-base font-bold text-gray-900">{t('title')}</h2>
                <p className="mt-0.5 text-sm text-gray-500">{t('subtitle')}</p>
            </div>

            <div className="grid gap-4 laptop:grid-cols-[320px_minmax(0,1fr)] laptop:items-start">
                <Panel
                    title={editing ? (editingSchedule ? t('editSchedule', { name: editingSchedule.name }) : t('newSchedule')) : t('schedulesTitle')}
                    hint={editing ? undefined : t('schedulesHint')}
                >
                    {editing ? (
                        <div className="p-4">
                            <OpeningScheduleEditor
                                key={editing.id ?? 'new'}
                                initial={editing}
                                saving={saving}
                                deleting={counting}
                                onSave={(draft) => void save(draft)}
                                onCancel={() => setEditing(null)}
                                onDelete={editingSchedule ? () => void askDelete(editingSchedule) : undefined}
                                onDirtyChange={onDirtyChange}
                            />
                        </div>
                    ) : (
                        <div className="p-2">
                            <ul className="space-y-1">
                                {schedules.map((schedule) => (
                                    <li key={schedule.id}>
                                        <button
                                            type="button"
                                            onClick={() => setEditing({ id: schedule.id, isDefault: schedule.isDefault, name: schedule.name, color: schedule.color, week: cloneWeek(schedule.week) })}
                                            className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start transition-colors hover:bg-gray-50"
                                        >
                                            <span aria-hidden className={`size-3.5 shrink-0 rounded-full ${SCHEDULE_COLOR_CLASSES[schedule.color].dot}`} />
                                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">{schedule.name}</span>
                                            {schedule.isDefault ? (
                                                <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                                                    {t('defaultBadge')}
                                                </span>
                                            ) : null}
                                            <Icon name={IconComponentsEnum.chevronRight} size={ESize.xs} color="text-gray-400" className="shrink-0 rtl:rotate-180" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <button
                                type="button"
                                onClick={startNew}
                                className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-25"
                            >
                                + {t('addSchedule')}
                            </button>
                        </div>
                    )}
                </Panel>

                <Panel
                    title={t('calendarTitle')}
                    hint={t('calendarHint')}
                    action={
                        <button
                            type="button"
                            onClick={() => onMonthChange('today')}
                            className="shrink-0 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                            {t('today')}
                        </button>
                    }
                >
                    <div className="flex items-center justify-between gap-2 px-3 pt-3 sm:px-4">
                        {navButton(-1, t('previousMonth'), IconComponentsEnum.chevronLeft)}
                        <span className="text-sm font-bold capitalize text-gray-900">{monthLabel}</span>
                        {navButton(1, t('nextMonth'), IconComponentsEnum.chevronRight)}
                    </div>
                    <div className="relative p-3 sm:p-4" aria-busy={loadingMonth || undefined}>
                        {loadingMonth ? <RefreshOverlay /> : null}
                        <OpeningMonthGrid
                            month={month}
                            todayKey={todayKey}
                            dayInfo={dayInfo}
                            selected={selection}
                            onDayClick={onDayClick}
                            onDayPointerDown={onDayPointerDown}
                            onDayPointerEnter={onDayPointerEnter}
                        />
                    </div>

                    {selection ? (
                        <OpeningApplyPanel
                            key={`${selection.from}-${selection.to}`}
                            selection={selection}
                            schedules={schedules}
                            reservationCounts={selectionReservationCounts}
                            applying={applying}
                            onApply={(scheduleId, note) => void apply(scheduleId, note)}
                            onClear={clearSelection}
                        />
                    ) : null}

                    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-gray-100 px-4 py-3" aria-label={t('legend')}>
                        {schedules.map((schedule) => (
                            <li key={schedule.id} className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
                                <Swatch schedule={schedule} />
                                {schedule.name}
                            </li>
                        ))}
                    </ul>
                </Panel>
            </div>

            {confirmDelete ? (
                <ConfirmationModal
                    overlay
                    danger
                    title={t('deleteTitle')}
                    itemName={confirmDelete.schedule.name}
                    description={t('deleteConfirm', { count: confirmDelete.count })}
                    submitBtnText={tCommon('delete')}
                    cancelBtnText={tCommon('cancel')}
                    isLoading={deleting}
                    onSubmit={() => void confirmDeletion()}
                    onCancel={() => setConfirmDelete(null)}
                />
            ) : null}
        </div>
    );
}

/** Settings tab: reusable weekly schedules painted on the calendar; students see the result in their space. */
export default function OrganismOpeningCalendarSettings({ onDirtyChange }: Readonly<{ onDirtyChange: DirtyReport }>) {
    const tCommon = useTranslations('common');
    const queryClient = useQueryClient();
    const todayKey = tunisTodayKey();
    const thisMonth = useMemo(() => {
        const today = dateFromKey(todayKey);
        return new Date(today.getFullYear(), today.getMonth(), 1);
    }, [todayKey]);
    const [month, setMonth] = useState(thisMonth);
    const [selection, setSelection] = useState<DateSelection | null>(null);
    const { from, to } = monthRange(month);

    const schedulesQuery = useQuery({
        queryKey: OPENING_SCHEDULES_KEY,
        queryFn: fetchSchedules,
        // A refetch while editing would swap the schedule under the editor.
        refetchOnWindowFocus: false,
    });
    const daysQuery = useQuery({
        queryKey: [...OPENING_DAYS_KEY, from, to],
        queryFn: () => fetchDays(from, to),
        placeholderData: keepPreviousData,
        enabled: Boolean(schedulesQuery.data),
    });
    const countsQuery = useQuery({
        queryKey: [...OPENING_DAYS_KEY, 'selection', selection?.from, selection?.to],
        queryFn: () => fetchDays(selection!.from, selection!.to),
        enabled: Boolean(selection),
    });

    const refresh = useCallback(
        async (schedulesToo: boolean) => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: OPENING_DAYS_KEY }),
                queryClient.invalidateQueries({ queryKey: OPENING_STUDENT_KEY }),
                schedulesToo ? queryClient.invalidateQueries({ queryKey: OPENING_SCHEDULES_KEY }) : null,
            ]);
        },
        [queryClient],
    );

    const actions = useMemo<OpeningCalendarActions>(
        () => ({
            saveSchedule: async ({ id, name, color, week }) => {
                const saved = id ? await updateSchedule(id, { name, color, week }) : await createSchedule({ name, color, week });
                await refresh(true);
                return saved;
            },
            deleteSchedule: async (id) => {
                const result = await deleteSchedule(id);
                await refresh(true);
                return result;
            },
            countScheduleDays: async (id) => (await fetchScheduleDaysCount(id)).count,
            applyDays: async (body) => {
                await applyDays(body);
                await refresh(false);
            },
        }),
        [refresh],
    );

    if (schedulesQuery.isLoading) {
        return (
            <div className="flex justify-center py-16">
                <Spinner color="text-primary-500" size={ESize.lg} />
            </div>
        );
    }
    if (!schedulesQuery.data) {
        return (
            <Label variant={EVariantLabel.bodySmall} color="text-danger-600">
                {schedulesQuery.error instanceof Error ? schedulesQuery.error.message : tCommon('error')}
            </Label>
        );
    }
    return (
        <OpeningCalendarSettingsView
            schedules={schedulesQuery.data}
            days={daysQuery.data?.days ?? []}
            month={month}
            todayKey={todayKey}
            onMonthChange={(step) =>
                setMonth((current) => (step === 'today' ? thisMonth : new Date(current.getFullYear(), current.getMonth() + step, 1)))
            }
            selection={selection}
            onSelectionChange={setSelection}
            selectionReservationCounts={countsQuery.data?.reservationCounts}
            loadingMonth={daysQuery.isLoading || daysQuery.isPlaceholderData}
            actions={actions}
            onDirtyChange={onDirtyChange}
        />
    );
}
