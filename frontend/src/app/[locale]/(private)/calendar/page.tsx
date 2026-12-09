'use client';

import AreaLoader from '@/components/Primitives/AreaLoader/AreaLoader';
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type DragEvent,
    type KeyboardEvent
} from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Button from '@/components/Primitives/Button/Button';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import ReservationFormModal, { type ReservationFormValues } from '@/components/Modals/ReservationFormModal/ReservationFormModal';
import FindFreeRoomModal from '@/components/Modals/FindFreeRoomModal/FindFreeRoomModal';
import {
    cancelReservation,
    createReservation,
    createReservationSeries,
    deleteFutureInSeries,
    deleteReservation,
    fetchCalendar, resolveReservationFormPrice,
    updateReservation,
    type ReservationRecord
} from '@/lib/reservation-api';
import { mapReservationConflictMessage } from '@/lib/reservation-conflicts';
import {
    buildColorLegend, moveReservationToDay,
    type CalendarColorBy
} from '@/lib/calendar-event-colors';
import { fetchRooms } from '@/lib/room-api';
import { fetchProfessors } from '@/lib/professor-api';
import {
    addDays,
    addMonths,
    endOfDay,
    formatDayLabel,
    formatDayMonth,
    formatDateTimeNumeric,
    formatMonthLabel, formatTime, formatWeekdayShort,
    isSameDay, startOfDay,
    startOfMonth,
    startOfWeek,
    toIsoDateKey
} from '@/lib/date-utils';
import {
    AddDayButton,
    EmptySlot,
    EventCard,
    MonthView,
    MonthYearPicker,
    SkeletonSlot,
    WeekView,
} from '@/components/Calendar';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuthorization } from '@/hooks/useAuthorization';
import {
    EButtonSize,
    EButtonType,
    ESize,
    EToastType,
    EVariantLabel,
    IconComponentsEnum
} from '@/Enum/Enum';

type CalendarView = 'day' | 'week' | 'month';

type CalendarModalState =
    | {
        mode: 'create';
        day?: Date;
        roomId?: string;
        startAt?: string;
        endAt?: string;
    }
    | { mode: 'edit'; reservation: ReservationRecord }
    | { mode: 'find-room'; day?: Date }
    | { mode: 'cancel' | 'delete' | 'delete-series'; reservation: ReservationRecord }
    | null;

function formatExportDate(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function toLocalDateTimeInput(date: Date, hours: number, minutes = 0): string {
    const d = new Date(date);
    d.setHours(hours, minutes, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Prefill "now-friendly" defaults: next full hour when booking for today (8h–20h), otherwise 9h.
function defaultCreateTimes(day: Date): { startAt: string; endAt: string } {
    const now = new Date();
    const nextHour = isSameDay(day, now) ? now.getHours() + 1 : 9;
    const startHour = nextHour >= 8 && nextHour <= 20 ? nextHour : 9;
    return {
        startAt: toLocalDateTimeInput(day, startHour),
        endAt: toLocalDateTimeInput(day, startHour + 1),
    };
}

// Rooms/professors endpoints cap perPage at 100 — walk the pages so filter options never
// silently truncate. Returns the same { data, meta } envelope as the single-page fetchers,
// so the shared ['rooms-options'] / ['professors-options'] cache entries stay shape-compatible
// with the other pages that observe them (e.g. reservations).
async function fetchAllPages<T>(
    fetchPage: (page: number) => Promise<{ data: T[]; meta: { hasMore: boolean } }>,
    maxPages = 10,
): Promise<{ data: T[]; meta: { hasMore: boolean } }> {
    const all: T[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
        const result = await fetchPage(page);
        all.push(...result.data);
        if (!result.meta?.hasMore) break;
    }
    return { data: all, meta: { hasMore: false } };
}

export default function CalendarPage() {
    const t = useTranslations('admin.calendar');
    const tPay = useTranslations('admin.reservations');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const { openToast, closeToast } = useToast();
    const { isAllowed } = useAuthorization();
    const canManage = isAllowed({ anyRoles: ['ADMIN', 'USER'] });
    const queryClient = useQueryClient();
    const [view, setView] = useState<CalendarView>('week');
    const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
    const [roomId, setRoomId] = useState('');
    const [professorId, setProfessorId] = useState('');
    const [colorBy, setColorBy] = useState<CalendarColorBy>('payment');
    const [isExporting, setIsExporting] = useState(false);
    const [modalState, setModalState] = useState<CalendarModalState>(null);
    const [isDatePickerOpen, setDatePickerOpen] = useState(false);
    const [dragOverKey, setDragOverKey] = useState<string | null>(null);
    const [navDirection, setNavDirection] = useState<'prev' | 'next' | 'none'>('none');
    // Wrapped in an object so re-targeting the same day still re-runs the focus effect.
    const [pendingFocus, setPendingFocus] = useState<{ key: string } | null>(null);
    const [today, setToday] = useState(() => startOfDay(new Date()));
    const dragEventRef = useRef<ReservationRecord | null>(null);
    const [dragGhost, setDragGhost] = useState<{ label: string; originKey: string } | null>(null);
    const suppressClickRef = useRef(false);
    const { openModal, closeModal, modalPortal } = useModal({
        closeCallBack: () => setModalState(null),
    });

    // Drop legacy calendar query params (?view=&date=&room=&professor=&color=) so filters stay in component state only.
    useEffect(() => {
        if (!window.location.search) return;
        window.history.replaceState(null, '', window.location.pathname);
    }, []);

    // Keep the "today" highlight accurate when the app stays open across midnight.
    useEffect(() => {
        const timer = window.setInterval(() => {
            const next = startOfDay(new Date());
            setToday((current) => (current.getTime() === next.getTime() ? current : next));
        }, 60_000);
        return () => window.clearInterval(timer);
    }, []);

    // After keyboard navigation, move DOM focus to the day cell of the new anchor
    // (roving tabindex: only the anchor cell is in the tab order).
    useEffect(() => {
        if (!pendingFocus) return;
        const cell = document.querySelector<HTMLElement>(
            `[data-cal-day="${CSS.escape(pendingFocus.key)}"]`,
        );
        cell?.focus();
    }, [pendingFocus]);

    const range = useMemo(() => {
        if (view === 'day') {
            const from = startOfDay(anchor);
            return { from, to: endOfDay(anchor), days: [from] };
        }
        if (view === 'week') {
            const from = startOfWeek(anchor);
            return {
                from,
                to: endOfDay(addDays(from, 6)),
                days: Array.from({ length: 7 }, (_, i) => addDays(from, i)),
            };
        }
        const monthStart = startOfMonth(anchor);
        const gridStart = startOfWeek(monthStart);
        const nextMonth = addMonths(monthStart, 1);
        const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
        return {
            from: gridStart,
            to: endOfDay(addDays(gridStart, 41)),
            days,
            monthStart,
            nextMonth,
        };
    }, [anchor, view]);

    const exportWeek = useMemo(() => {
        const from = startOfWeek(anchor);
        return {
            from,
            to: endOfDay(addDays(from, 6)),
        };
    }, [anchor]);

    const { data: roomsData } = useQuery({
        queryKey: ['rooms-options'],
        queryFn: () => fetchAllPages((page) => fetchRooms({ page, perPage: 100 })),
        staleTime: 5 * 60 * 1000,
    });

    const { data: professorsData } = useQuery({
        queryKey: ['professors-options'],
        queryFn: () => fetchAllPages((page) => fetchProfessors({ page, perPage: 100 })),
        staleTime: 5 * 60 * 1000,
    });

    const { data: events = [], isLoading, isPlaceholderData, fetchStatus, isError, refetch } = useQuery({
        queryKey: [
            'calendar',
            range.from.toISOString(),
            range.to.toISOString(),
            roomId,
            professorId,
        ],
        queryFn: () =>
            fetchCalendar({
                from: range.from.toISOString(),
                to: range.to.toISOString(),
                roomId: roomId || undefined,
                professorId: professorId || undefined,
            }),
        // Keep the previous range's events visible while a new range loads —
        // the grid no longer blanks out between period switches.
        placeholderData: keepPreviousData,
    });

    const rooms = roomsData?.data ?? [];
    const professors = professorsData?.data ?? [];

    const createMutation = useMutation({
        mutationFn: createReservation,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['calendar'] });
            queryClient.invalidateQueries({ queryKey: ['reservations'] });
            queryClient.invalidateQueries({ queryKey: ['professor-reservations'] });
            openToast(tCommon('success'), tPay('created'), { type: EToastType.SUCCESS });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), mapReservationConflictMessage(error.message, tPay), {
                type: EToastType.ERROR,
            }),
    });

    const seriesMutation = useMutation({
        mutationFn: createReservationSeries,
        onSuccess: (result) => {
            queryClient.invalidateQueries({ queryKey: ['calendar'] });
            queryClient.invalidateQueries({ queryKey: ['reservations'] });
            queryClient.invalidateQueries({ queryKey: ['professor-reservations'] });
            openToast(tCommon('success'), tPay('seriesCreated', { count: result.count }), {
                type: EToastType.SUCCESS,
            });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), mapReservationConflictMessage(error.message, tPay), {
                type: EToastType.ERROR,
            }),
    });

    const updateMutation = useMutation({
        mutationFn: ({
            id,
            body,
        }: {
            id: string;
            body: Parameters<typeof updateReservation>[1];
        }) => updateReservation(id, body),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['calendar'] });
            queryClient.invalidateQueries({ queryKey: ['reservations'] });
            queryClient.invalidateQueries({ queryKey: ['professor-reservations'] });
            openToast(tCommon('success'), tPay('updated'), { type: EToastType.SUCCESS });
            setModalState(null);
            closeModal();
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), mapReservationConflictMessage(error.message, tPay), {
                type: EToastType.ERROR,
            }),
    });

    const rescheduleMutation = useMutation({
        mutationFn: ({
            id,
            body,
        }: {
            id: string;
            body: Parameters<typeof updateReservation>[1];
            /** Where the booking was, to offer "Undo". Absent for the undo itself. */
            previous?: { startAt: string; endAt: string };
        }) => updateReservation(id, body),
        onSuccess: (_result, { id, body, previous }) => {
            queryClient.invalidateQueries({ queryKey: ['calendar'] });
            queryClient.invalidateQueries({ queryKey: ['reservations'] });
            queryClient.invalidateQueries({ queryKey: ['professor-reservations'] });
            if (!previous) {
                openToast(tCommon('success'), t('rescheduleUndone'), { type: EToastType.SUCCESS });
                return;
            }
            const toastId = `calendar-move-${id}-${body.startAt}`;
            openToast(
                tCommon('success'),
                <Div className="flex flex-wrap items-center gap-3">
                    <span>{t('rescheduleTo', { at: formatDateTimeNumeric(body.startAt) })}</span>
                    <Button
                        id="cal-undo-move"
                        type={EButtonType.secondary}
                        size={EButtonSize.small}
                        text={t('undo')}
                        onClick={() => {
                            closeToast(toastId);
                            rescheduleMutation.mutate({ id, body: previous });
                        }}
                    />
                </Div>,
                { type: EToastType.SUCCESS, duration: 10000 },
                toastId,
            );
        },
        onError: (error: Error) =>
            openToast(tCommon('error'), mapReservationConflictMessage(error.message, tPay), {
                type: EToastType.ERROR,
            }),
    });

    const closeAfterChange = (message: string) => {
        queryClient.invalidateQueries({ queryKey: ['calendar'] });
        queryClient.invalidateQueries({ queryKey: ['reservations'] });
        queryClient.invalidateQueries({ queryKey: ['professor-reservations'] });
        queryClient.invalidateQueries({ queryKey: ['professor'] });
        queryClient.invalidateQueries({ queryKey: ['unpaid-summary'] });
        openToast(tCommon('success'), message, { type: EToastType.SUCCESS });
        setModalState(null);
        closeModal();
    };
    const showError = (error: Error) => openToast(tCommon('error'), error.message, { type: EToastType.ERROR });

    const cancelMutation = useMutation({
        mutationFn: cancelReservation,
        onSuccess: () => closeAfterChange(tPay('cancelled')),
        onError: showError,
    });
    const deleteMutation = useMutation({
        mutationFn: deleteReservation,
        onSuccess: () => closeAfterChange(tPay('deleted')),
        onError: showError,
    });
    const deleteSeriesMutation = useMutation({
        mutationFn: deleteFutureInSeries,
        onSuccess: () => closeAfterChange(tPay('seriesDeleted')),
        onError: showError,
    });

    const handleFormSubmit = useCallback(
        async (values: ReservationFormValues) => {
            const resolvedPrice = resolveReservationFormPrice(values, rooms, professors);
            if (resolvedPrice === null) {
                openToast(tCommon('error'), tPay('priceInvalid'), { type: EToastType.ERROR });
                return;
            }

            const payload = {
                title: values.title.trim() || undefined,
                roomId: values.roomId,
                professorId: values.professorId || null,
                startAt: new Date(values.startAt).toISOString(),
                endAt: new Date(values.endAt).toISOString(),
                notes: values.notes.trim() || undefined,
                status: values.status,
                isPaid: values.isPaid,
                price: resolvedPrice,
            };

            if (modalState?.mode === 'edit') {
                await updateMutation.mutateAsync({
                    id: modalState.reservation.id,
                    body: payload,
                });
                return;
            }

            if (values.recurring) {
                await seriesMutation.mutateAsync({
                    ...payload,
                    professorId: values.professorId || undefined,
                    frequency: values.frequency,
                    until: values.until,
                });
                return;
            }

            await createMutation.mutateAsync({
                ...payload,
                professorId: values.professorId || undefined,
                notes: values.notes.trim() || undefined,
            });
        },
        [createMutation, modalState, openToast, professors, rooms, seriesMutation, tPay, tCommon, updateMutation],
    );

    const openCreateForDay = useCallback(
        (day: Date) => {
            if (!canManage) return;
            if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
            }
            setModalState({ mode: 'create', day });
            openModal();
        },
        [canManage, openModal],
    );

    const openEditReservation = useCallback(
        (reservation: ReservationRecord) => {
            if (!canManage) return;
            if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
            }
            setModalState({ mode: 'edit', reservation });
            openModal();
        },
        [canManage, openModal],
    );

    const handleEventDragStart = useCallback(
        (event: ReservationRecord, e: DragEvent) => {
            if (!canManage) return;
            dragEventRef.current = event;
            setDragGhost({
                label: `${formatTime(event.startAt, locale)} – ${formatTime(event.endAt, locale)}`,
                originKey: new Date(event.startAt).toDateString(),
            });
            e.dataTransfer.setData('text/plain', event.id);
            e.dataTransfer.effectAllowed = 'move';
        },
        [canManage, locale],
    );

    const handleDayDrop = useCallback(
        (day: Date, e: DragEvent) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOverKey(null);
            setDragGhost(null);
            if (!canManage) return;

            const dragged =
                dragEventRef.current ??
                events.find((item) => item.id === e.dataTransfer.getData('text/plain'));
            dragEventRef.current = null;
            if (!dragged) return;

            const next = moveReservationToDay(dragged, day);
            if (!next) return;

            suppressClickRef.current = true;
            rescheduleMutation.mutate({
                id: dragged.id,
                body: { startAt: next.startAt, endAt: next.endAt },
                previous: { startAt: dragged.startAt, endAt: dragged.endAt },
            });
        },
        [canManage, events, rescheduleMutation],
    );

    const handleDayDragOver = useCallback(
        (day: Date, e: DragEvent) => {
            if (!canManage) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setDragOverKey(day.toDateString());
        },
        [canManage],
    );

    const handleDayDragLeave = useCallback((day: Date, e: DragEvent) => {
        // dragenter/dragleave bubble from children — only clear when the pointer
        // truly leaves the day cell.
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setDragOverKey((current) => (current === day.toDateString() ? null : current));
    }, []);

    const clearDragOver = useCallback(() => {
        setDragOverKey(null);
        setDragGhost(null);
    }, []);
    const ghostLabel = dragGhost && dragOverKey !== dragGhost.originKey ? dragGhost.label : null;

    const roomOptions = useMemo(
        () => [
            { value: '', label: t('allRooms') },
            ...rooms.map((room) => ({
                value: room.id,
                label: room.name,
            })),
        ],
        [rooms, t],
    );

    const professorOptions = useMemo(
        () => [
            { value: '', label: t('allProfessors') },
            ...professors.map((professor) => ({
                value: professor.id,
                label: `${professor.firstName} ${professor.lastName}`,
            })),
        ],
        [professors, t],
    );

    const viewOptions = useMemo(
        () => [
            { value: 'day', label: t('day') },
            { value: 'week', label: t('week') },
            { value: 'month', label: t('month') },
        ],
        [t],
    );

    const colorByOptions = useMemo(
        () => [
            { value: 'payment', label: t('colorByPayment') },
            { value: 'room', label: t('colorByRoom') },
            { value: 'professor', label: t('colorByProfessor') },
        ],
        [t],
    );

    const colorLabels = useMemo(
        () => ({
            paid: tPay('paid'),
            unpaid: tPay('unpaid'),
            noProfessor: tPay('noProfessor'),
        }),
        [tPay],
    );

    const legendItems = useMemo(
        () => buildColorLegend(events, colorBy, colorLabels),
        [events, colorBy, colorLabels],
    );

    const eventsByDay = useMemo(() => {
        const map = new Map<string, ReservationRecord[]>();
        for (const day of range.days) {
            map.set(day.toDateString(), []);
        }
        for (const event of events) {
            const key = new Date(event.startAt).toDateString();
            const list = map.get(key);
            if (list) list.push(event);
        }
        return map;
    }, [range.days, events]);

    const periodLabel = useMemo(() => {
        if (view === 'day') return formatDayLabel(anchor, locale);
        if (view === 'week') {
            const start = startOfWeek(anchor);
            return `${formatDayLabel(start, locale)} – ${formatDayLabel(addDays(start, 6), locale)}`;
        }
        return formatMonthLabel(anchor, locale);
    }, [anchor, locale, view]);

    const goPrev = () => {
        setNavDirection('prev');
        if (view === 'day') setAnchor((d) => addDays(d, -1));
        else if (view === 'week') setAnchor((d) => addDays(d, -7));
        else setAnchor((d) => addMonths(d, -1));
    };

    const goNext = () => {
        setNavDirection('next');
        if (view === 'day') setAnchor((d) => addDays(d, 1));
        else if (view === 'week') setAnchor((d) => addDays(d, 7));
        else setAnchor((d) => addMonths(d, 1));
    };

    const goToday = () => {
        setNavDirection('none');
        setAnchor(startOfDay(new Date()));
    };

    const goToDay = (day: Date) => {
        setNavDirection('none');
        setAnchor(startOfDay(day));
        setView('day');
    };

    // Clicking anywhere on a day only creates on desktop — on touch layouts the whole-cell
    // hit area caused accidental modal opens while scrolling. The + button and the empty
    // slot stay explicit, tappable affordances on every screen size.
    const handleCellClick = (day: Date) => {
        if (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches) return;
        openCreateForDay(day);
    };

    // Keyboard navigation: ← → step by day (week by 7), ↑ ↓ step by week in month view,
    // T jumps to today, D/W/M switch views. Ignored while typing or when a dialog is open.
    const handleShortcutsKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.altKey || e.ctrlKey || e.metaKey || modalState || isDatePickerOpen) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('input, textarea, select, [role="dialog"]')) return;

        const key = e.key;
        const step = view === 'week' ? 7 : 1;

        // Right to left, the previous day is on the right.
        const backKey = locale === 'ar' ? 'ArrowRight' : 'ArrowLeft';
        const forwardKey = locale === 'ar' ? 'ArrowLeft' : 'ArrowRight';

        if (key === backKey) {
            e.preventDefault();
            setNavDirection('prev');
            setAnchor((d) => addDays(d, -step));
            setPendingFocus({ key: addDays(anchor, -step).toDateString() });
        } else if (key === forwardKey) {
            e.preventDefault();
            setNavDirection('next');
            setAnchor((d) => addDays(d, step));
            setPendingFocus({ key: addDays(anchor, step).toDateString() });
        } else if (view === 'month' && key === 'ArrowDown') {
            e.preventDefault();
            setNavDirection('next');
            setAnchor((d) => addDays(d, 7));
            setPendingFocus({ key: addDays(anchor, 7).toDateString() });
        } else if (view === 'month' && key === 'ArrowUp') {
            e.preventDefault();
            setNavDirection('prev');
            setAnchor((d) => addDays(d, -7));
            setPendingFocus({ key: addDays(anchor, -7).toDateString() });
        } else if (key === 't' || key === 'T') {
            e.preventDefault();
            goToday();
        } else if (key === 'd' || key === 'D') {
            setNavDirection('none');
            setView('day');
        } else if (key === 'w' || key === 'W') {
            setNavDirection('none');
            setView('week');
        } else if (key === 'm' || key === 'M') {
            setNavDirection('none');
            setView('month');
        }
    };

    const calendarAnimClass =
        navDirection === 'prev'
            ? 'cal-anim-prev'
            : navDirection === 'next'
                ? 'cal-anim-next'
                : 'cal-anim-fade';

    const weekdayHeaders = useMemo(
        () =>
            Array.from({ length: 7 }, (_, i) =>
                addDays(startOfWeek(new Date()), i).toLocaleDateString(locale, {
                    weekday: 'short',
                }),
            ),
        [locale],
    );

    const handleExportPdf = useCallback(async () => {
        const roomsToExport = roomId
            ? rooms.filter((room) => room.id === roomId)
            : rooms;
        if (roomsToExport.length === 0) {
            openToast(tCommon('error'), t('exportNoRooms'), { type: EToastType.ERROR });
            return;
        }

        setIsExporting(true);
        try {
            if (view === 'day') {
                const day = startOfDay(anchor);
                const dayEvents = await fetchCalendar({
                    from: day.toISOString(),
                    to: endOfDay(day).toISOString(),
                    roomId: roomId || undefined,
                    professorId: professorId || undefined,
                });
                const { exportDailyCalendarPdf } = await import('@/lib/export-daily-calendar-pdf');
                exportDailyCalendarPdf({
                    day,
                    rooms: roomsToExport,
                    events: dayEvents,
                    labels: {
                        title: t('exportDayTitle'),
                        dayLabel: t('exportDayLabel', {
                            date: formatExportDate(day),
                        }),
                        morningSection: t('exportMorningSection'),
                        eveningSection: t('exportEveningSection'),
                        empty: t('empty'),
                        roomColumn: t('exportRoomColumn'),
                    },
                });
            } else {
                const weekEvents = await fetchCalendar({
                    from: exportWeek.from.toISOString(),
                    to: exportWeek.to.toISOString(),
                    roomId: roomId || undefined,
                    professorId: professorId || undefined,
                });
                const { exportWeeklyCalendarPdf } = await import('@/lib/export-weekly-calendar-pdf');
                exportWeeklyCalendarPdf({
                    anchor,
                    rooms: roomsToExport,
                    events: weekEvents,
                    labels: {
                        title: t('exportTitle'),
                        weekRange: t('exportWeekRange', {
                            from: formatExportDate(exportWeek.from),
                            to: formatExportDate(exportWeek.to),
                        }),
                        morningSection: t('exportMorningSection'),
                        eveningSection: t('exportEveningSection'),
                        empty: t('empty'),
                    },
                });
            }
            openToast(tCommon('success'), t('exportSuccess'), { type: EToastType.SUCCESS });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : t('exportError');
            openToast(tCommon('error'), message, { type: EToastType.ERROR });
        } finally {
            setIsExporting(false);
        }
    }, [
        anchor,
        exportWeek.from,
        exportWeek.to,
        openToast,
        professorId,
        roomId,
        rooms,
        t,
        tCommon,
        view,
    ]);

    return (
        <>
            {modalPortal(
                modalState?.mode === 'cancel' || modalState?.mode === 'delete' || modalState?.mode === 'delete-series' ? (
                    <ConfirmationModal
                        danger
                        icon={modalState.mode === 'cancel' ? IconComponentsEnum.alert : undefined}
                        title={
                            modalState.mode === 'cancel'
                                ? tPay('cancelAction')
                                : modalState.mode === 'delete'
                                    ? tCommon('delete')
                                    : tPay('deleteSeriesFuture')
                        }
                        description={
                            modalState.mode === 'cancel'
                                ? tPay('cancelConfirm')
                                : modalState.mode === 'delete'
                                    ? tPay('deleteConfirm')
                                    : tPay('deleteSeriesFutureConfirm')
                        }
                        itemName={[
                            modalState.reservation.title || modalState.reservation.room?.name,
                            formatDateTimeNumeric(modalState.reservation.startAt),
                        ].filter(Boolean).join(' · ')}
                        submitBtnText={modalState.mode === 'cancel' ? tPay('cancelAction') : tCommon('delete')}
                        cancelBtnText={tCommon('return')}
                        isLoading={cancelMutation.isPending || deleteMutation.isPending || deleteSeriesMutation.isPending}
                        onSubmit={() => {
                            const id = modalState.reservation.id;
                            if (modalState.mode === 'cancel') cancelMutation.mutate(id);
                            else if (modalState.mode === 'delete') deleteMutation.mutate(id);
                            else deleteSeriesMutation.mutate(id);
                        }}
                    />
                ) : modalState?.mode === 'find-room' ? (
                    <FindFreeRoomModal
                        defaultStartAt={modalState.day ? defaultCreateTimes(modalState.day).startAt : undefined}
                        defaultEndAt={modalState.day ? defaultCreateTimes(modalState.day).endAt : undefined}
                        onSelect={({ roomId, startAt, endAt }) => {
                            setModalState({
                                mode: 'create',
                                roomId,
                                startAt,
                                endAt,
                            });
                        }}
                    />
                ) : modalState ? (
                    <ReservationFormModal
                        key={
                            modalState.mode === 'create'
                                ? `create-${modalState.roomId ?? ''}-${modalState.startAt ?? ''}-${modalState.endAt ?? ''}-${modalState.day?.toISOString() ?? ''}`
                                : modalState.reservation.id
                        }
                        mode={modalState.mode}
                        reservation={modalState.mode === 'edit' ? modalState.reservation : null}
                        rooms={rooms}
                        professors={professors}
                        onSubmit={handleFormSubmit}
                        isLoading={
                            createMutation.isPending ||
                            updateMutation.isPending ||
                            seriesMutation.isPending
                        }
                        onCancelReservation={
                            modalState.mode === 'edit'
                                ? () => setModalState({ mode: 'cancel', reservation: modalState.reservation })
                                : undefined
                        }
                        onDelete={
                            modalState.mode === 'edit'
                                ? () => setModalState({ mode: 'delete', reservation: modalState.reservation })
                                : undefined
                        }
                        onDeleteSeriesFuture={
                            modalState.mode === 'edit' && modalState.reservation.seriesId
                                ? () => setModalState({ mode: 'delete-series', reservation: modalState.reservation })
                                : undefined
                        }
                        defaultRoomId={
                            modalState.mode === 'create' ? modalState.roomId : undefined
                        }
                        defaultStartAt={
                            modalState.mode === 'create'
                                ? modalState.startAt ??
                                (modalState.day
                                    ? defaultCreateTimes(modalState.day).startAt
                                    : undefined)
                                : undefined
                        }
                        defaultEndAt={
                            modalState.mode === 'create'
                                ? modalState.endAt ??
                                (modalState.day
                                    ? defaultCreateTimes(modalState.day).endAt
                                    : undefined)
                                : undefined
                        }
                    />
                ) : null,
            )}
            <LayoutWrapper
                title={t('title')}
                subTitle={t('subtitle')}
                mainSection={
                    <Div className="relative mx-auto space-y-6" onKeyDown={handleShortcutsKeyDown}>
                        {(isLoading || isPlaceholderData) && fetchStatus !== 'paused' ? <AreaLoader /> : null}
                        <Div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
                            <Div className="flex flex-col gap-3">
                                <Div className="flex flex-wrap items-center justify-between gap-3">
                                    <Div className="inline-flex items-center gap-1 rounded-xl border border-gray-100 bg-gray-50 p-1">
                                        <Button
                                            id="cal-prev"
                                            type={EButtonType.tertiary}
                                            size={EButtonSize.small}
                                            iconPosition="only"
                                            icon={{
                                                name: IconComponentsEnum.chevronLeft,
                                                size: ESize.sm,
                                                color: 'text-gray-600',
                                            }}
                                            aria-label={t('prev')}
                                            className="rtl:-scale-x-100"
                                            onClick={goPrev}
                                        />
                                        <Button
                                            id="cal-today"
                                            type={EButtonType.tertiary}
                                            size={EButtonSize.small}
                                            text={t('today')}
                                            onClick={goToday}
                                        />
                                        <Button
                                            id="cal-next"
                                            type={EButtonType.tertiary}
                                            size={EButtonSize.small}
                                            iconPosition="only"
                                            icon={{
                                                name: IconComponentsEnum.chevronRight,
                                                size: ESize.sm,
                                                color: 'text-gray-600',
                                            }}
                                            aria-label={t('next')}
                                            className="rtl:-scale-x-100"
                                            onClick={goNext}
                                        />
                                    </Div>
                                    <Div className="hidden h-6 w-px bg-gray-100 sm:block" />
                                    <Div className="relative flex items-center gap-2">
                                        <Button
                                            id="cal-period"
                                            type={EButtonType.tertiary}
                                            size={EButtonSize.medium}
                                            text={periodLabel}
                                            iconPosition="right"
                                            icon={{
                                                name: IconComponentsEnum.chevronDown,
                                                size: ESize.sm,
                                                color: 'text-gray-500',
                                            }}
                                            aria-label={t('chooseDate')}
                                            aria-expanded={isDatePickerOpen}
                                            className="text-lg font-semibold capitalize text-primary-700"
                                            onClick={() => {
                                                setNavDirection('none');
                                                setDatePickerOpen((open) => !open);
                                            }}
                                        />
                                        {isDatePickerOpen ? (
                                            <MonthYearPicker
                                                locale={locale}
                                                anchor={anchor}
                                                dialogLabel={t('chooseDate')}
                                                prevLabel={t('prev')}
                                                nextLabel={t('next')}
                                                onSelect={(date) => {
                                                    setDatePickerOpen(false);
                                                    setNavDirection('none');
                                                    setAnchor(date);
                                                }}
                                                onClose={() => setDatePickerOpen(false)}
                                            />
                                        ) : null}
                                    </Div>
                                    <Tabs
                                        options={viewOptions}
                                        value={view}
                                        onChange={(value) => {
                                            if (value === 'day' || value === 'week' || value === 'month') {
                                                setNavDirection('none');
                                                setView(value);
                                            }
                                        }}
                                        variant="pills"
                                    />
                                </Div>

                                <Div className="flex flex-wrap items-center gap-3">
                                    <Div className="flex flex-1 flex-wrap items-center gap-3">
                                        <Div className="w-full sm:w-48">
                                            <Dropdown
                                                leftIcon="filter"
                                                options={roomOptions}
                                                value={roomId}
                                                onChange={(value) => {
                                                    if (typeof value === 'string') setRoomId(value);
                                                }}
                                            />
                                        </Div>
                                        <Div className="w-full sm:w-52">
                                            <Dropdown
                                                leftIcon="filter"
                                                options={professorOptions}
                                                value={professorId}
                                                searchable
                                                onChange={(value) => {
                                                    if (typeof value === 'string') setProfessorId(value);
                                                }}
                                            />
                                        </Div>
                                        <Div className="w-full sm:w-52">
                                            <Dropdown
                                                options={colorByOptions}
                                                value={colorBy}
                                                onChange={(value) => {
                                                    if (
                                                        value === 'payment' ||
                                                        value === 'room' ||
                                                        value === 'professor'
                                                    ) {
                                                        setColorBy(value);
                                                    }
                                                }}
                                            />
                                        </Div>
                                        <Button
                                            id="cal-export-pdf"
                                            type={EButtonType.secondary}
                                            size={EButtonSize.medium}
                                            text={view === 'day' ? t('exportDayPdf') : t('exportPdf')}
                                            isLoading={isExporting}
                                            className="sm:ms-auto"
                                            iconPosition="left"
                                            icon={{
                                                name: IconComponentsEnum.pdf,
                                                size: ESize.sm,
                                                color: 'text-primary-500',
                                            }}
                                            onClick={() => {
                                                void handleExportPdf();
                                            }}
                                        />
                                        {canManage ? (
                                            <Button
                                                id="cal-find-room"
                                                type={EButtonType.primary}
                                                size={EButtonSize.medium}
                                                text={tPay('findRoom')}
                                                onClick={() => {
                                                    setModalState({
                                                        mode: 'find-room',
                                                        day: startOfDay(anchor),
                                                    });
                                                    openModal();
                                                }}
                                            />
                                        ) : null}
                                    </Div>
                                </Div>
                            </Div>
                            {legendItems.length > 0 ? (
                                <Div className="mt-3 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3">
                                    <Label variant={EVariantLabel.caption} color="text-gray-500">
                                        {t('legend')}
                                    </Label>
                                    {legendItems.map((item) => (
                                        <Div key={item.label} className="inline-flex items-center gap-1.5">
                                            <Div className={`size-2.5 rounded-full ${item.swatchClass}`} />
                                            <Label variant={EVariantLabel.caption} color="text-gray-600">
                                                {item.label}
                                            </Label>
                                        </Div>
                                    ))}
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color="text-gray-400"
                                        className="hidden min-w-0 truncate lg:block lg:max-w-md"
                                    >
                                        {t('keyboardHint')}
                                    </Label>
                                    {canManage ? (
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color="text-gray-400"
                                            className="ms-auto hidden sm:pointer-fine:block"
                                        >
                                            {t('dragHint')}
                                        </Label>
                                    ) : null}
                                </Div>
                            ) : null}
                        </Div>

                        {isError ? <ErrorState onRetry={() => void refetch()} /> : null}

                        <Div
                            key={`${view}-${toIsoDateKey(range.from)}`}
                            className={`overflow-clip rounded-2xl border border-gray-100 bg-white shadow-sm ${calendarAnimClass}`}
                        >
                            {view === 'day' ? (
                                <Div
                                    data-cal-day={range.days[0].toDateString()}
                                    tabIndex={0}
                                    aria-label={`${formatDayLabel(range.days[0], locale)} · ${t('eventsCount', { count: eventsByDay.get(range.days[0].toDateString())?.length ?? 0 })}`}
                                    aria-current={isSameDay(range.days[0], today) ? 'date' : undefined}
                                    onDragOver={(e: DragEvent) => handleDayDragOver(range.days[0], e)}
                                    onDragLeave={(e: DragEvent) => handleDayDragLeave(range.days[0], e)}
                                    onDrop={(e: DragEvent) => handleDayDrop(range.days[0], e)}
                                    className={`group outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400 ${canManage ? 'cursor-pointer' : ''} ${dragOverKey === range.days[0].toDateString() ? 'bg-primary-25/80 ring-2 ring-inset ring-primary-400' : ''}`}
                                    onClick={() => handleCellClick(range.days[0])}
                                >
                                    <Div className="flex items-center justify-between border-b border-gray-100 bg-gray-25 px-5 py-3.5 sm:sticky sm:top-[4.5rem] sm:z-10 lg:top-[4.75rem]">
                                        <Div>
                                            <Label
                                                variant={EVariantLabel.caption}
                                                color="text-gray-500"
                                                className="font-semibold capitalize"
                                            >
                                                {formatWeekdayShort(range.days[0], locale)}
                                            </Label>
                                            <Label
                                                variant={EVariantLabel.subtitle}
                                                color="text-gray-900"
                                                className="block font-semibold"
                                            >
                                                {formatDayMonth(range.days[0], locale)}
                                            </Label>
                                        </Div>
                                        {canManage ? (
                                            <AddDayButton
                                                onClick={() => openCreateForDay(range.days[0])}
                                                ariaLabel={t('addReservation')}
                                            />
                                        ) : null}
                                    </Div>
                                    <Div className="p-4 sm:p-5">
                                        {ghostLabel && dragOverKey === range.days[0].toDateString() ? (
                                            <Div className="mb-3 rounded-lg border-2 border-dashed border-primary-400 bg-primary-25 px-2 py-1.5 text-center text-sm font-semibold text-primary-700">
                                                {ghostLabel}
                                            </Div>
                                        ) : null}
                                        {isLoading ? (
                                            <SkeletonSlot variant="card" count={3} />
                                        ) : (eventsByDay.get(range.days[0].toDateString()) ?? []).length === 0 ? (
                                            <EmptySlot
                                                label={
                                                    dragOverKey === range.days[0].toDateString() && canManage
                                                        ? t('dropHere')
                                                        : canManage
                                                            ? t('addReservation')
                                                            : t('empty')
                                                }
                                                actionable={canManage}
                                                droppable={canManage && dragOverKey === range.days[0].toDateString()}
                                                onClick={canManage ? () => openCreateForDay(range.days[0]) : undefined}
                                            />
                                        ) : (
                                            <Div className="max-w-md space-y-2" onClick={(e) => e.stopPropagation()}>
                                                {(eventsByDay.get(range.days[0].toDateString()) ?? []).map((event) => (
                                                    <EventCard
                                                        key={event.id}
                                                        event={event}
                                                        paidLabel={tPay('paid')}
                                                        unpaidLabel={tPay('unpaid')}
                                                        colorBy={colorBy}
                                                        noProfessorLabel={tPay('noProfessor')}
                                                        locale={locale}
                                                        draggable={canManage}
                                                        onDragStart={handleEventDragStart}
                                                        onDragEnd={clearDragOver}
                                                        onEdit={canManage ? openEditReservation : undefined}
                                                    />
                                                ))}
                                            </Div>
                                        )}
                                    </Div>
                                </Div>
                            ) : null}

                            {view === 'week' ? (
                                <WeekView
                                    days={range.days}
                                    eventsByDay={eventsByDay}
                                    today={today}
                                    anchor={anchor}
                                    locale={locale}
                                    isLoading={isLoading}
                                    canManage={canManage}
                                    addDayLabel={t('addReservation')}
                                    dropHereLabel={t('dropHere')}
                                    emptyLabel={t('empty')}
                                    eventsCountLabel={(count) => t('eventsCount', { count })}
                                    onAddDay={openCreateForDay}
                                    onCellClick={handleCellClick}
                                    dragOverKey={dragOverKey}
                                    ghostLabel={ghostLabel}
                                    onDayDragOver={handleDayDragOver}
                                    onDayDragLeave={handleDayDragLeave}
                                    onDayDrop={handleDayDrop}
                                    onEventDragStart={handleEventDragStart}
                                    onEventDragEnd={clearDragOver}
                                    paidLabel={tPay('paid')}
                                    unpaidLabel={tPay('unpaid')}
                                    colorBy={colorBy}
                                    noProfessorLabel={tPay('noProfessor')}
                                    onEditEvent={canManage ? openEditReservation : undefined}
                                />
                            ) : null}

                            {view === 'month' ? (
                                <MonthView
                                    days={range.days}
                                    monthStart={range.monthStart}
                                    nextMonth={range.nextMonth}
                                    eventsByDay={eventsByDay}
                                    today={today}
                                    anchor={anchor}
                                    locale={locale}
                                    isLoading={isLoading}
                                    canManage={canManage}
                                    weekdayHeaders={weekdayHeaders}
                                    addDayLabel={t('addReservation')}
                                    eventsCountLabel={(count) => t('eventsCount', { count })}
                                    moreEventsLabel={(count) => t('moreEvents', { count })}
                                    onAddDay={openCreateForDay}
                                    onCellClick={handleCellClick}
                                    onSelectDay={goToDay}
                                    ghostLabel={ghostLabel}
                                    renderDayList={(day, dayEvents) => (
                                        <Div className="space-y-3 border-t border-gray-100 p-4">
                                            <Div className="flex flex-wrap items-center justify-between gap-2">
                                                <Button
                                                    id="cal-open-day"
                                                    type={EButtonType.tertiary}
                                                    size={EButtonSize.small}
                                                    text={formatDayLabel(day, locale)}
                                                    className="font-semibold capitalize"
                                                    onClick={() => goToDay(day)}
                                                />
                                                {canManage ? (
                                                    <Button
                                                        id="cal-day-list-add"
                                                        type={EButtonType.secondary}
                                                        size={EButtonSize.small}
                                                        text={t('addReservation')}
                                                        onClick={() => openCreateForDay(day)}
                                                    />
                                                ) : null}
                                            </Div>
                                            {dayEvents.length === 0 ? (
                                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                                    {t('empty')}
                                                </Label>
                                            ) : (
                                                dayEvents.map((event) => (
                                                    <EventCard
                                                        key={event.id}
                                                        event={event}
                                                        locale={locale}
                                                        paidLabel={tPay('paid')}
                                                        unpaidLabel={tPay('unpaid')}
                                                        colorBy={colorBy}
                                                        noProfessorLabel={tPay('noProfessor')}
                                                        onEdit={canManage ? openEditReservation : undefined}
                                                    />
                                                ))
                                            )}
                                        </Div>
                                    )}
                                    dragOverKey={dragOverKey}
                                    onDayDragOver={handleDayDragOver}
                                    onDayDragLeave={handleDayDragLeave}
                                    onDayDrop={handleDayDrop}
                                    onEventDragStart={handleEventDragStart}
                                    onEventDragEnd={clearDragOver}
                                    colorBy={colorBy}
                                    colorLabels={colorLabels}
                                    onEditEvent={canManage ? openEditReservation : undefined}
                                />
                            ) : null}
                        </Div>
                    </Div>
                }
            />
        </>
    );
}
