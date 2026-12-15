'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useForm, type ReactFormExtendedApi } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Modal from '@/components/Primitives/Modal/Modal';
import { DrawerActions, DrawerForm, DrawerScrollContent } from '@/components/Primitives/DrawerLayout/DrawerLayout';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Div from '@/components/Primitives/Div/Div';
import Button from '@/components/Primitives/Button/Button';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Checkbox from '@/components/Primitives/Checkbox/Checkbox';
import DatePickerField from '@/components/Primitives/DatePicker/DatePickerField';
import TimePickerField from '@/components/Primitives/DatePicker/TimePickerField';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import FormCancelButton from '@/components/Modals/FormCancelButton/FormCancelButton';
import { useDiscardGuard } from '@/hooks/useDiscardGuard';
import { useFormDirty } from '@/hooks/useFormDirty';
import { useCurrentModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EInputType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import type { AvailabilityRoom, ReservationRecord, ReservationStatus } from '@/lib/reservation-api';
import {
    calculateRoomReservationPrice,
    inferReservationPriceMode,
    resolveReservationPriceFromMode,
    type ReservationPriceMode,
    fetchAvailability,
    formatMoney,
    resolveReservationFormPrice,
    bookerName,
    isStudentBooking,
} from '@/lib/reservation-api';
import { addDays, toIsoDateKey } from '@/lib/date-utils';
import { formatSaleNumber } from '@/lib/pos-api';
import type { RoomRecord } from '@/lib/room-api';
import type { ProfessorRecord } from '@/lib/professor-api';

export interface ReservationFormValues {
    title: string;
    roomId: string;
    professorId: string;
    date: string;
    startTime: string;
    endTime: string;
    startAt: string;
    endAt: string;
    notes: string;
    status: ReservationStatus;
    isPaid: boolean;
    priceMode: ReservationPriceMode;
    price: string;
    recurring: boolean;
    frequency: 'WEEKLY' | 'MONTHLY';
    until: string;
}

function priceToInput(value?: number | string | null): string {
    if (value === undefined || value === null || value === '') return '';
    const amount = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(amount)) return '';
    return String(amount);
}

function isValidPrice(value: string): boolean {
    if (!value.trim()) return false;
    const amount = Number(value);
    return !Number.isNaN(amount) && amount >= 0;
}

type ReservationFormInstance = ReactFormExtendedApi<
    ReservationFormValues,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    unknown
>;

interface ReservationFormPriceHelpers {
    getFieldValue: ReservationFormInstance['getFieldValue'];
    setFieldValue: ReservationFormInstance['setFieldValue'];
}

function applyPriceFromMode(
    form: ReservationFormPriceHelpers,
    rooms: RoomRecord[],
    professors: ProfessorRecord[],
) {
    const mode = form.getFieldValue('priceMode');
    if (mode === 'MANUAL') return;

    const room = rooms.find((item) => item.id === form.getFieldValue('roomId'));
    const professor = professors.find((item) => item.id === form.getFieldValue('professorId'));
    const calculated = resolveReservationPriceFromMode(mode, {
        manualPrice: form.getFieldValue('price'),
        room,
        professor,
        startAt: form.getFieldValue('startAt'),
        endAt: form.getFieldValue('endAt'),
    });

    if (calculated !== null) {
        form.setFieldValue('price', String(calculated));
    }
}

function normalizePriceMode(
    mode: ReservationPriceMode,
    professor?: ProfessorRecord | null,
): ReservationPriceMode {
    if (mode === 'PROFESSOR' && professor?.specialPrice == null) {
        return 'ROOM';
    }
    return mode;
}

const PROFESSOR_SPECIAL_PRICE_DURATION_MINUTES = 120;
const DAY_MINUTES = 24 * 60;
/** The latest a booking that runs past midnight can end. */
const NIGHT_END = '06:00';

/** An end in the night, before a start in the daytime, is on the next day. */
function endsNextDay(startTime: string, endTime: string): boolean {
    return Boolean(endTime) && endTime <= NIGHT_END && startTime > NIGHT_END;
}

function getTimeRangeMinutes(startTime: string, endTime: string): number | null {
    const toMinutes = (value: string) => {
        const match = /^(\d{2}):(\d{2})$/.exec(value);
        return match ? Number(match[1]) * 60 + Number(match[2]) : null;
    };
    const start = toMinutes(startTime);
    const end = toMinutes(endTime);
    if (start === null || end === null) return null;
    const length = (endsNextDay(startTime, endTime) ? end + DAY_MINUTES : end) - start;
    return length > 0 ? length : null;
}

function autoSelectPriceMode(form: ReservationFormPriceHelpers, professors: ProfessorRecord[]) {
    const professor = professors.find((item) => item.id === form.getFieldValue('professorId'));
    const currentMode = form.getFieldValue('priceMode');
    let nextMode = normalizePriceMode(currentMode, professor);

    if (professor?.specialPrice != null) {
        const totalMinutes = getTimeRangeMinutes(
            form.getFieldValue('startTime'),
            form.getFieldValue('endTime'),
        );
        if (totalMinutes !== null) {
            nextMode = totalMinutes === PROFESSOR_SPECIAL_PRICE_DURATION_MINUTES ? 'PROFESSOR' : 'MANUAL';
        }
    }

    if (nextMode !== currentMode) {
        form.setFieldValue('priceMode', nextMode);
    }
}

function toLocalInputValue(iso?: string | null): string {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dateFromLocal(value?: string): string {
    if (!value) return '';
    return value.split('T')[0] ?? '';
}

function timeFromLocal(value?: string): string {
    if (!value) return '';
    const [, timePart = ''] = value.split('T');
    return timePart.slice(0, 5);
}

function joinLocal(date: string, time: string): string {
    if (!date || !time) return '';
    return `${date}T${time}`;
}

function joinEnd(date: string, startTime: string, endTime: string): string {
    if (!date || !endsNextDay(startTime, endTime)) return joinLocal(date, endTime);
    return joinLocal(toIsoDateKey(addDays(new Date(`${date}T00:00`), 1)), endTime);
}

function syncReservationSlot(
    form: ReservationFormPriceHelpers,
    next: { date?: string; startTime?: string; endTime?: string },
    rooms: RoomRecord[],
    professors: ProfessorRecord[],
    autoPriceMode: boolean,
) {
    const date = next.date ?? form.getFieldValue('date');
    const startTime = next.startTime ?? form.getFieldValue('startTime');
    const endTime = next.endTime ?? form.getFieldValue('endTime');
    if (next.date !== undefined) form.setFieldValue('date', next.date);
    if (next.startTime !== undefined) form.setFieldValue('startTime', next.startTime);
    if (next.endTime !== undefined) form.setFieldValue('endTime', next.endTime);
    form.setFieldValue('startAt', joinLocal(date, startTime));
    form.setFieldValue('endAt', joinEnd(date, startTime, endTime));
    if (autoPriceMode) autoSelectPriceMode(form, professors);
    applyPriceFromMode(form, rooms, professors);
}

function getDurationParts(startAt: string, endAt: string): { hours: number; minutes: number } | null {
    if (!startAt || !endAt) return null;
    const ms = new Date(endAt).getTime() - new Date(startAt).getTime();
    if (!(ms > 0)) return null;
    const totalMinutes = Math.round(ms / 60000);
    return {
        hours: Math.floor(totalMinutes / 60),
        minutes: totalMinutes % 60,
    };
}

/** The end that keeps the booking's length when its start moves, or null when there is none to keep. */
function shiftEndTime(previousStart: string, previousEnd: string, nextStart: string): string | null {
    const length = getTimeRangeMinutes(previousStart, previousEnd);
    const match = /^(\d{2}):(\d{2})$/.exec(nextStart);
    if (length === null || !match) return null;
    let end = Number(match[1]) * 60 + Number(match[2]) + length;
    if (end >= DAY_MINUTES) {
        // Past midnight, up to the latest end the form reads as the next day.
        end = nextStart > NIGHT_END ? Math.min(end - DAY_MINUTES, 6 * 60) : DAY_MINUTES - 1;
    }
    return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

function FormSection({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
    return (
        <Div className="space-y-3">
            <Label variant={EVariantLabel.h6} color="text-gray-900">
                {title}
            </Label>
            {children}
        </Div>
    );
}

function localInputToIso(value: string): string | null {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString();
}

function RoomAlternativesPanel({
    preferredRoomId,
    startAt,
    endAt,
    status,
    excludeReservationId,
    onSelectRoom,
}: Readonly<{
    preferredRoomId: string;
    startAt: string;
    endAt: string;
    status: ReservationStatus;
    excludeReservationId?: string;
    onSelectRoom: (roomId: string) => void;
}>) {
    const t = useTranslations('admin.reservations');

    const range = useMemo(() => {
        if (!preferredRoomId || !startAt || !endAt || status !== 'CONFIRMED') {
            return null;
        }
        const start = new Date(startAt);
        const end = new Date(endAt);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
            return null;
        }
        const startIso = localInputToIso(startAt);
        const endIso = localInputToIso(endAt);
        if (!startIso || !endIso) return null;
        return { startIso, endIso };
    }, [preferredRoomId, startAt, endAt, status]);

    const { data, isFetching } = useQuery({
        queryKey: [
            'room-alternatives',
            range?.startIso,
            range?.endIso,
            preferredRoomId,
            excludeReservationId,
        ],
        queryFn: () =>
            fetchAvailability({
                startAt: range!.startIso,
                endAt: range!.endIso,
                preferredRoomId,
                excludeReservationId,
            }),
        enabled: Boolean(range),
        staleTime: 15_000,
    });

    if (!range) return null;

    const preferredBusy = data?.preferredAvailable === false;
    const alternatives = (data?.alternatives ?? []).slice(0, 5);

    if (!preferredBusy) {
        if (data?.preferredAvailable === true) {
            return (
                <Div className="rounded-xl border border-success-100 bg-success-50 px-3 py-2">
                    <Label variant={EVariantLabel.caption} color="text-success-700">
                        {t('alternatives.roomFree')}
                    </Label>
                </Div>
            );
        }
        return isFetching ? (
            <Label variant={EVariantLabel.caption} color="text-gray-500">
                {t('alternatives.checking')}
            </Label>
        ) : null;
    }

    return (
        <Div className="space-y-2 rounded-xl border border-warning-200 bg-warning-50 px-3 py-3">
            <Label variant={EVariantLabel.h6} color="text-warning-800" className="block">
                {t('alternatives.busyTitle')}
            </Label>
            <Label variant={EVariantLabel.caption} color="text-warning-700" className="block">
                {t('alternatives.busyHint')}
            </Label>
            {alternatives.length === 0 ? (
                <Label variant={EVariantLabel.caption} color="text-gray-600" className="block">
                    {t('alternatives.none')}
                </Label>
            ) : (
                <Div className="space-y-2">
                    {alternatives.map((room: AvailabilityRoom) => (
                        <Div
                            key={room.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-100 bg-white px-3 py-2"
                        >
                            <Div className="min-w-0">
                                <Label
                                    variant={EVariantLabel.bodySmall}
                                    color="text-gray-900"
                                    className="block"
                                >
                                    {room.name}
                                </Label>
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {t('findRoomCapacity', { count: room.capacity })}
                                    {' · '}
                                    {t('findRoomEstimated', { price: formatMoney(room.estimatedPrice) })}
                                </Label>
                            </Div>
                            <Button
                                id={`alt-room-${room.id}`}
                                type={EButtonType.secondary}
                                size={EButtonSize.small}
                                text={t('alternatives.useRoom')}
                                onClick={() => onSelectRoom(room.id)}
                            />
                        </Div>
                    ))}
                </Div>
            )}
        </Div>
    );
}

interface ReservationFormModalProps {
    mode: 'create' | 'edit';
    reservation?: ReservationRecord | null;
    rooms: RoomRecord[];
    professors: ProfessorRecord[];
    roomsLoading?: boolean;
    professorsLoading?: boolean;
    onSubmit: (values: ReservationFormValues) => Promise<void>;
    isLoading?: boolean;
    /** Prefills the create form (e.g. when created from a calendar day click). Local `YYYY-MM-DDTHH:mm` format. */
    defaultStartAt?: string;
    defaultEndAt?: string;
    defaultRoomId?: string;
    onDeleteSeriesFuture?: () => void;
    isDeletingSeries?: boolean;
    /** Edit mode: open the "cancel this booking" confirmation. */
    onCancelReservation?: () => void;
    /** Edit mode: open the "delete this booking" confirmation. */
    onDelete?: () => void;
}

export default function ReservationFormModal({
    mode,
    reservation,
    rooms,
    professors,
    roomsLoading,
    professorsLoading,
    onSubmit,
    isLoading = false,
    defaultStartAt,
    defaultEndAt,
    defaultRoomId,
    onDeleteSeriesFuture,
    isDeletingSeries = false,
    onCancelReservation,
    onDelete,
}: Readonly<ReservationFormModalProps>) {
    const t = useTranslations('admin.reservations');
    const tCommon = useTranslations('common');
    const tStatus = useTranslations('status');
    const { closeModal } = useCurrentModal();
    const isEdit = mode === 'edit';
    // The till says when it is paid, and it has no professor.
    const ofStudent = isStudentBooking(reservation);

    const roomOptions = useMemo(
        () => rooms.map((room) => ({ value: room.id, label: room.name })),
        [rooms],
    );
    const professorOptions = useMemo(
        () =>
            professors.map((p) => ({
                value: p.id,
                label: `${p.firstName} ${p.lastName}`,
            })),
        [professors],
    );

    const defaultValues: ReservationFormValues = {
        title: reservation?.title ?? '',
        roomId: reservation?.roomId ?? defaultRoomId ?? '',
        professorId: reservation?.professorId ?? '',
        // A new booking from the list starts on today, not on an empty date.
        date: dateFromLocal(reservation ? toLocalInputValue(reservation.startAt) : (defaultStartAt ?? toLocalInputValue(new Date().toISOString()))),
        startTime: timeFromLocal(reservation ? toLocalInputValue(reservation.startAt) : defaultStartAt),
        endTime: timeFromLocal(reservation ? toLocalInputValue(reservation.endAt) : defaultEndAt),
        startAt: reservation ? toLocalInputValue(reservation.startAt) : defaultStartAt ?? '',
        endAt: reservation ? toLocalInputValue(reservation.endAt) : defaultEndAt ?? '',
        notes: reservation?.notes ?? '',
        status: (reservation?.status ?? 'CONFIRMED') as ReservationStatus,
        isPaid: reservation?.isPaid ?? false,
        priceMode: 'ROOM',
        price: priceToInput(reservation?.price),
        recurring: false,
        frequency: 'WEEKLY',
        until: '',
    };

    const { openToast } = useToast();

    const [priceRejected, setPriceRejected] = useState(false);
    const [confirmCancelStatus, setConfirmCancelStatus] = useState(false);

    const form = useForm({
        defaultValues,
        onSubmit: async ({ value }) => {
            const values = {
                ...value,
                startAt: joinLocal(value.date, value.startTime),
                endAt: joinEnd(value.date, value.startTime, value.endTime),
            };
            // A refused price keeps the dialog open, with the reason under the price.
            if (resolveReservationFormPrice(values, rooms, professors) === null) {
                setPriceRejected(true);
                openToast(tCommon('error'), t('priceInvalid'), { type: EToastType.ERROR });
                return;
            }
            setPriceRejected(false);
            await onSubmit(values);
            closeModal();
        },
    });

    const baseline: ReservationFormValues = reservation
        ? {
            ...defaultValues,
            priceMode: inferReservationPriceMode(
                reservation.price,
                rooms.find((item) => item.id === reservation.roomId),
                professors.find((item) => item.id === reservation.professorId),
                defaultValues.startAt,
                defaultValues.endAt,
            ),
        }
        : defaultValues;
    // startAt and endAt are derived from the date and the two times.
    const isDirty = useFormDirty(form, baseline, ['startAt', 'endAt']);
    const { guard, dialog: discardDialog } = useDiscardGuard(isDirty);

    useEffect(() => {
        if (!reservation) return;
        const room = rooms.find((item) => item.id === reservation.roomId);
        const professor = professors.find((item) => item.id === reservation.professorId);
        const startAt = toLocalInputValue(reservation.startAt);
        const endAt = toLocalInputValue(reservation.endAt);
        const priceMode = inferReservationPriceMode(
            reservation.price,
            room,
            professor,
            startAt,
            endAt,
        );

        form.setFieldValue('title', reservation.title ?? '');
        form.setFieldValue('roomId', reservation.roomId);
        form.setFieldValue('professorId', reservation.professorId ?? '');
        form.setFieldValue('date', dateFromLocal(startAt));
        form.setFieldValue('startTime', timeFromLocal(startAt));
        form.setFieldValue('endTime', timeFromLocal(endAt));
        form.setFieldValue('startAt', startAt);
        form.setFieldValue('endAt', endAt);
        form.setFieldValue('notes', reservation.notes ?? '');
        form.setFieldValue('status', reservation.status);
        form.setFieldValue('isPaid', reservation.isPaid);
        form.setFieldValue('priceMode', priceMode);
        form.setFieldValue('price', priceToInput(reservation.price));
    }, [reservation, form, rooms, professors]);

    const handleFormSubmit = async () => {
        await form.handleSubmit();
        if (!form.state.isValid) {
            openToast(tCommon('error'), t('fillRequiredFields'), { type: EToastType.ERROR });
        }
    };

    return (
        <Modal
            title={isEdit ? t('edit') : t('create')}
            subTitle={isEdit ? t('formSubtitleEdit') : t('formSubtitleCreate')}
            canClose
            canCloseOnClickOutisde
            isDrawer
            isDirty={isDirty}
        >
            <DrawerForm
                onSubmit={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    await handleFormSubmit();
                }}
            >
                <DrawerScrollContent className="gap-6">
                    <FormSection title={t('sectionBooking')}>
                        <Div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {ofStudent ? (
                                <Div>
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="mb-1.5 block">
                                        {t('student')}
                                    </Label>
                                    <Label
                                        variant={EVariantLabel.body}
                                        color="text-gray-900"
                                        className="block break-words py-2 font-semibold"
                                    >
                                        {reservation ? bookerName(reservation) : ''}
                                    </Label>
                                </Div>
                            ) : (
                            <form.Field
                                name="professorId"
                                validators={{
                                    onSubmit: ({ value }) =>
                                        value ? undefined : t('fieldRequired', { field: t('professor') }),
                                }}
                            >
                                {({ state, handleChange }) => {
                                    const hasError = state.meta.errors?.length > 0;
                                    return (
                                        <div data-field-error={hasError || undefined}>
                                            <Dropdown
                                                label={t('professor')}
                                                required
                                                searchable
                                                options={professorOptions}
                                                isLoading={professorsLoading}
                                                value={state.value}
                                                onChange={(value) => {
                                                    if (typeof value === 'string') {
                                                        handleChange(value);
                                                        if (isEdit) {
                                                            const professor = professors.find(
                                                                (item) => item.id === value,
                                                            );
                                                            const currentMode = form.getFieldValue('priceMode');
                                                            const nextMode = normalizePriceMode(
                                                                currentMode,
                                                                professor,
                                                            );
                                                            if (nextMode !== currentMode) {
                                                                form.setFieldValue('priceMode', nextMode);
                                                            }
                                                        } else {
                                                            autoSelectPriceMode(form, professors);
                                                        }
                                                        applyPriceFromMode(form, rooms, professors);
                                                    }
                                                }}
                                                placeholder={t('professor')}
                                                error={hasError}
                                                hintText={hasError ? String(state.meta.errors[0]) : undefined}
                                            />
                                        </div>
                                    );
                                }}
                            </form.Field>
                            )}
                            <form.Field
                                name="roomId"
                                validators={{
                                    onSubmit: ({ value }) =>
                                        value ? undefined : t('fieldRequired', { field: t('room') }),
                                }}
                            >
                                {({ state, handleChange }) => {
                                    const hasError = state.meta.errors?.length > 0;
                                    return (
                                        <div data-field-error={hasError || undefined}>
                                            <Dropdown
                                                label={t('room')}
                                                required
                                                options={roomOptions}
                                                isLoading={roomsLoading}
                                                value={state.value}
                                                onChange={(value) => {
                                                    if (typeof value === 'string') handleChange(value);
                                                    applyPriceFromMode(form, rooms, professors);
                                                }}
                                                placeholder={t('room')}
                                                error={hasError}
                                                hintText={hasError ? String(state.meta.errors[0]) : undefined}
                                            />
                                        </div>
                                    );
                                }}
                            </form.Field>
                        </Div>
                        <form.Field
                            name="date"
                            validators={{
                                onSubmit: ({ value }) =>
                                    value ? undefined : t('fieldRequired', { field: t('date') }),
                            }}
                        >
                            {({ state, handleChange }) => {
                                const hasError = state.meta.errors?.length > 0;
                                return (
                                    <div data-field-error={hasError || undefined}>
                                        <DatePickerField
                                            id="reservation-date"
                                            label={t('date')}
                                            required
                                            value={state.value}
                                            error={hasError}
                                            onChange={(value) => {
                                                handleChange(value);
                                                syncReservationSlot(
                                                    form,
                                                    { date: value },
                                                    rooms,
                                                    professors,
                                                    !isEdit,
                                                );
                                            }}
                                        />
                                        {hasError ? (
                                            <Label
                                                variant={EVariantLabel.hint}
                                                color="text-danger-500"
                                                className="mt-1.5 block"
                                            >
                                                {String(state.meta.errors[0])}
                                            </Label>
                                        ) : null}
                                    </div>
                                );
                            }}
                        </form.Field>
                        <Div className="grid grid-cols-2 gap-3">
                            <form.Field
                                name="startTime"
                                validators={{
                                    onSubmit: ({ value }) =>
                                        value ? undefined : t('fieldRequired', { field: t('startAt') }),
                                }}
                            >
                                {({ state, handleChange }) => {
                                    const errorMsg =
                                        typeof state.meta.errors?.[0] === 'string'
                                            ? state.meta.errors[0]
                                            : undefined;
                                    return (
                                        <div data-field-error={errorMsg ? true : undefined}>
                                            <Label
                                                variant={EVariantLabel.bodySmall}
                                                color="text-gray-700"
                                                className="mb-1.5 block"
                                            >
                                                {t('startAt')}
                                                <Label
                                                    color="text-primary-500"
                                                    className="align-middle"
                                                    variant={EVariantLabel.bodySmall}
                                                >
                                                    *
                                                </Label>
                                            </Label>
                                            <TimePickerField
                                                id="reservation-start-time"
                                                value={state.value}
                                                error={Boolean(errorMsg)}
                                                onChange={(value) => {
                                                    const endTime = shiftEndTime(
                                                        form.getFieldValue('startTime'),
                                                        form.getFieldValue('endTime'),
                                                        value,
                                                    );
                                                    handleChange(value);
                                                    syncReservationSlot(
                                                        form,
                                                        { startTime: value, ...(endTime ? { endTime } : {}) },
                                                        rooms,
                                                        professors,
                                                        !isEdit,
                                                    );
                                                }}
                                            />
                                            {errorMsg ? (
                                                <Label
                                                    variant={EVariantLabel.hint}
                                                    color="text-danger-500"
                                                    className="mt-1.5 block"
                                                >
                                                    {errorMsg}
                                                </Label>
                                            ) : null}
                                        </div>
                                    );
                                }}
                            </form.Field>
                            <form.Field
                                name="endTime"
                                validators={{
                                    onChangeListenTo: ['startTime'],
                                    onSubmit: ({ value, fieldApi }) => {
                                        if (!value) return t('fieldRequired', { field: t('endAt') });
                                        const startTime = fieldApi.form.getFieldValue('startTime');
                                        if (startTime && value <= startTime && !endsNextDay(startTime, value)) {
                                            return t('endAfterStart', {
                                                start: startTime,
                                                end: value,
                                            });
                                        }
                                        return undefined;
                                    },
                                    onChange: ({ value, fieldApi }) => {
                                        if (!value) return undefined;
                                        const startTime = fieldApi.form.getFieldValue('startTime');
                                        if (startTime && value <= startTime && !endsNextDay(startTime, value)) {
                                            return t('endAfterStart', {
                                                start: startTime,
                                                end: value,
                                            });
                                        }
                                        return undefined;
                                    },
                                }}
                            >
                                {({ state, handleChange }) => {
                                    const errorMsg =
                                        typeof state.meta.errors?.[0] === 'string'
                                            ? state.meta.errors[0]
                                            : undefined;
                                    return (
                                        <div data-field-error={errorMsg ? true : undefined}>
                                            <Label
                                                variant={EVariantLabel.bodySmall}
                                                color="text-gray-700"
                                                className="mb-1.5 block"
                                            >
                                                {t('endAt')}
                                                <Label
                                                    color="text-primary-500"
                                                    className="align-middle"
                                                    variant={EVariantLabel.bodySmall}
                                                >
                                                    *
                                                </Label>
                                            </Label>
                                            <TimePickerField
                                                id="reservation-end-time"
                                                value={state.value}
                                                error={Boolean(errorMsg)}
                                                onChange={(value) => {
                                                    handleChange(value);
                                                    syncReservationSlot(
                                                        form,
                                                        { endTime: value },
                                                        rooms,
                                                        professors,
                                                        !isEdit,
                                                    );
                                                }}
                                            />
                                            {errorMsg ? (
                                                <Label
                                                    variant={EVariantLabel.hint}
                                                    color="text-danger-500"
                                                    className="mt-1.5 block"
                                                >
                                                    {errorMsg}
                                                </Label>
                                            ) : null}
                                        </div>
                                    );
                                }}
                            </form.Field>
                        </Div>
                        <form.Subscribe
                            selector={(s) => ({
                                startAt: s.values.startAt,
                                endAt: s.values.endAt,
                            })}
                        >
                            {({ startAt, endAt }) => {
                                const duration = getDurationParts(startAt, endAt);
                                if (!duration) return null;
                                return (
                                    <Div className="flex flex-wrap items-center gap-2">
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color="text-primary-700"
                                            className="w-fit rounded-full bg-primary-50 px-3 py-1 font-semibold"
                                        >
                                            {t('duration', duration)}
                                        </Label>
                                        {dateFromLocal(startAt) !== dateFromLocal(endAt) ? (
                                            <Label variant={EVariantLabel.caption} color="text-gray-500">
                                                {t('endsNextDay')}
                                            </Label>
                                        ) : null}
                                    </Div>
                                );
                            }}
                        </form.Subscribe>
                        <form.Subscribe
                            selector={(s) => ({
                                roomId: s.values.roomId,
                                startAt: s.values.startAt,
                                endAt: s.values.endAt,
                                status: s.values.status,
                            })}
                        >
                            {({ roomId, startAt, endAt, status }) => (
                                <RoomAlternativesPanel
                                    preferredRoomId={roomId}
                                    startAt={startAt}
                                    endAt={endAt}
                                    status={status}
                                    excludeReservationId={isEdit ? reservation?.id : undefined}
                                    onSelectRoom={(nextRoomId) => {
                                        form.setFieldValue('roomId', nextRoomId);
                                        applyPriceFromMode(form, rooms, professors);
                                    }}
                                />
                            )}
                        </form.Subscribe>
                    </FormSection>

                    <FormSection title={t('sectionPricing')}>
                        <form.Subscribe selector={(s) => s.values.professorId}>
                            {(professorId) => {
                                const professor = professors.find((p) => p.id === professorId);
                                const canUseProfessorPrice = professor?.specialPrice != null;
                                const priceModeOptions = [
                                    { value: 'MANUAL', label: t('priceModeManual') },
                                    { value: 'ROOM', label: t('priceModeRoom') },
                                    ...(canUseProfessorPrice
                                        ? [{ value: 'PROFESSOR', label: t('priceModeProfessor') }]
                                        : []),
                                ];

                                return (
                                    <form.Field name="priceMode">
                                        {({ state, handleChange }) => (
                                            <Dropdown
                                                label={t('priceMode')}
                                                options={priceModeOptions}
                                                value={state.value}
                                                onChange={(value) => {
                                                    if (
                                                        value === 'MANUAL' ||
                                                        value === 'ROOM' ||
                                                        value === 'PROFESSOR'
                                                    ) {
                                                        handleChange(value);
                                                        applyPriceFromMode(form, rooms, professors);
                                                    }
                                                }}
                                            />
                                        )}
                                    </form.Field>
                                );
                            }}
                        </form.Subscribe>
                        <form.Subscribe
                            selector={(s) => ({
                                priceMode: s.values.priceMode,
                                roomId: s.values.roomId,
                                professorId: s.values.professorId,
                                startAt: s.values.startAt,
                                endAt: s.values.endAt,
                            })}
                        >
                            {({ priceMode, roomId, professorId, startAt, endAt }) => {
                                const room = rooms.find((r) => r.id === roomId);
                                const professor = professors.find((p) => p.id === professorId);
                                const calculated = resolveReservationPriceFromMode(priceMode, {
                                    manualPrice: form.getFieldValue('price'),
                                    room,
                                    professor,
                                    startAt,
                                    endAt,
                                });
                                const roomCalculated = calculateRoomReservationPrice(
                                    room?.pricePerHour ?? undefined,
                                    startAt,
                                    endAt,
                                );

                                if (priceMode === 'MANUAL') {
                                    return (
                                        <form.Field
                                            name="price"
                                            validators={{
                                                onSubmit: ({ value }) =>
                                                    isValidPrice(value) ? undefined : t('priceInvalid'),
                                            }}
                                        >
                                            {({ state, handleChange }) => (
                                                <Input
                                                    label={t('price')}
                                                    value={state.value}
                                                    id="reservation-price"
                                                    type={EInputType.number}
                                                    required
                                                    error={!!state.meta.errors?.length}
                                                    hintText={
                                                        state.meta.errors?.[0]
                                                            ? String(state.meta.errors[0])
                                                            : undefined
                                                    }
                                                    suffix={<span className="pe-2 text-sm text-gray-500">DT</span>}
                                                    onChange={(e) => handleChange(e.target.value)}
                                                />
                                            )}
                                        </form.Field>
                                    );
                                }

                                return (
                                    <Div className="rounded-xl border border-gray-100 bg-gray-50 px-3 py-3">
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color="text-gray-500"
                                            className="block"
                                        >
                                            {t('price')}
                                        </Label>
                                        <Label
                                            as="p"
                                            variant={EVariantLabel.h5}
                                            color="text-primary-700"
                                            className="mt-0.5 block"
                                        >
                                            {calculated === null ? '—' : formatMoney(calculated)}
                                        </Label>
                                        {priceRejected && calculated === null ? (
                                            <Label
                                                variant={EVariantLabel.hint}
                                                color="text-danger-600"
                                                className="mt-1 block"
                                            >
                                                {t('priceInvalid')}
                                            </Label>
                                        ) : null}
                                        {priceMode === 'PROFESSOR' && professor?.specialPrice != null ? (
                                            <Label
                                                variant={EVariantLabel.caption}
                                                color="text-gray-500"
                                                className="mt-1 block"
                                            >
                                                {t('priceHintSpecial', {
                                                    price: formatMoney(professor.specialPrice),
                                                })}
                                            </Label>
                                        ) : room ? (
                                            <Label
                                                variant={EVariantLabel.caption}
                                                color="text-gray-500"
                                                className="mt-1 block"
                                            >
                                                {t('priceHint', {
                                                    rate: formatMoney(room.pricePerHour),
                                                })}
                                                {roomCalculated !== null
                                                    ? ` (${formatMoney(roomCalculated)})`
                                                    : ''}
                                            </Label>
                                        ) : null}
                                    </Div>
                                );
                            }}
                        </form.Subscribe>
                        <Div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {ofStudent ? (
                                <Div>
                                    <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="mb-1.5 block">
                                        {t('payment')}
                                    </Label>
                                    <Label
                                        variant={EVariantLabel.bodySmall}
                                        color={reservation?.isPaid ? 'text-success-700' : 'text-warning-700'}
                                        className="block font-semibold"
                                    >
                                        {reservation?.isPaid ? t('paid') : t('unpaid')}
                                    </Label>
                                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                                        {reservation?.saleOrder
                                            ? t('studentPaidAtTill', { number: formatSaleNumber(reservation.saleOrder.number) })
                                            : t('studentFree')}
                                    </Label>
                                </Div>
                            ) : (
                            <form.Field name="isPaid">
                                {({ state, handleChange }) => (
                                    <Dropdown
                                        label={t('payment')}
                                        options={[
                                            { value: 'false', label: t('unpaid') },
                                            { value: 'true', label: t('paid') },
                                        ]}
                                        value={state.value ? 'true' : 'false'}
                                        onChange={(value) => handleChange(value === 'true')}
                                    />
                                )}
                            </form.Field>
                            )}
                            <form.Field name="status">
                                {({ state, handleChange }) => (
                                    <Dropdown
                                        label={t('status')}
                                        options={[
                                            { value: 'CONFIRMED', label: tStatus('confirmed') },
                                            { value: 'CANCELLED', label: tStatus('cancelled') },
                                        ]}
                                        value={state.value}
                                        onChange={(value) => {
                                            if (value === 'CANCELLED' && reservation?.status !== 'CANCELLED') {
                                                if (state.value !== 'CANCELLED') setConfirmCancelStatus(true);
                                                return;
                                            }
                                            if (value === 'CONFIRMED' || value === 'CANCELLED') {
                                                handleChange(value);
                                            }
                                        }}
                                    />
                                )}
                            </form.Field>
                        </Div>
                    </FormSection>

                    <FormSection title={t('sectionDetails')}>
                        <form.Field name="title">
                            {({ state, handleChange }) => (
                                <Input
                                    label={t('titleField')}
                                    value={state.value}
                                    id="reservation-title"
                                    onChange={(e) => handleChange(e.target.value)}
                                />
                            )}
                        </form.Field>
                        <form.Field name="notes">
                            {({ state, handleChange }) => (
                                <Input
                                    label={t('notes')}
                                    value={state.value}
                                    id="reservation-notes"
                                    isTextArea
                                    rows={3}
                                    onChange={(e) => handleChange(e.target.value)}
                                />
                            )}
                        </form.Field>
                        {!isEdit ? (
                            <Div className="space-y-3 rounded-xl border border-gray-100 bg-gray-50 px-3 py-3">
                                <form.Field name="recurring">
                                    {({ state, handleChange }) => (
                                        <Checkbox
                                            id="reservation-recurring"
                                            checked={state.value}
                                            label={t('recurring')}
                                            onChange={(e) => handleChange(e.target.checked)}
                                        />
                                    )}
                                </form.Field>
                                <form.Subscribe selector={(s) => s.values.recurring}>
                                    {(recurring) =>
                                        recurring ? (
                                            <Div className="space-y-3">
                                                <form.Field name="frequency">
                                                    {({ state, handleChange }) => (
                                                        <Dropdown
                                                            label={t('frequency')}
                                                            options={[
                                                                {
                                                                    value: 'WEEKLY',
                                                                    label: t('frequencyWeekly'),
                                                                },
                                                                {
                                                                    value: 'MONTHLY',
                                                                    label: t('frequencyMonthly'),
                                                                },
                                                            ]}
                                                            value={state.value}
                                                            onChange={(value) => {
                                                                if (
                                                                    value === 'WEEKLY' ||
                                                                    value === 'MONTHLY'
                                                                ) {
                                                                    handleChange(value);
                                                                }
                                                            }}
                                                        />
                                                    )}
                                                </form.Field>
                                                <form.Field
                                                    name="until"
                                                    validators={{
                                                        onSubmit: ({ value }) =>
                                                            value ? undefined : t('untilRequired'),
                                                    }}
                                                >
                                                    {({ state, handleChange }) => (
                                                        <div>
                                                            <DatePickerField
                                                                id="reservation-until"
                                                                label={t('until')}
                                                                required
                                                                value={state.value}
                                                                error={!!state.meta.errors?.length}
                                                                onChange={handleChange}
                                                            />
                                                            {state.meta.errors?.[0] ? (
                                                                <Label
                                                                    variant={EVariantLabel.hint}
                                                                    color="text-danger-500"
                                                                    className="mt-1.5 block"
                                                                >
                                                                    {String(state.meta.errors[0])}
                                                                </Label>
                                                            ) : null}
                                                        </div>
                                                    )}
                                                </form.Field>
                                            </Div>
                                        ) : null
                                    }
                                </form.Subscribe>
                            </Div>
                        ) : null}
                    </FormSection>

                    {isEdit && reservation?.seriesId ? (
                        <Div className="rounded-xl border border-warning-100 bg-warning-25 px-3 py-3">
                            <Label
                                variant={EVariantLabel.caption}
                                color="text-warning-700"
                                className="mb-2 block"
                            >
                                {t('seriesMemberHint')}
                            </Label>
                            {onDeleteSeriesFuture ? (
                                <Button
                                    id="reservation-delete-series-future"
                                    type={EButtonType.secondary}
                                    size={EButtonSize.small}
                                    text={t('deleteSeriesFuture')}
                                    isLoading={isDeletingSeries}
                                    loadingText={tCommon('processing')}
                                    onClick={() => guard(onDeleteSeriesFuture)}
                                />
                            ) : null}
                        </Div>
                    ) : null}

                    {isEdit && (onCancelReservation || onDelete) ? (
                        <Div className="flex flex-wrap gap-2 border-t border-gray-100 pt-4">
                            {onCancelReservation && reservation?.status === 'CONFIRMED' ? (
                                <Button
                                    id="reservation-cancel-booking"
                                    type={EButtonType.secondary}
                                    size={EButtonSize.small}
                                    text={t('cancelAction')}
                                    onClick={() => guard(onCancelReservation)}
                                />
                            ) : null}
                            {onDelete ? (
                                <Button
                                    id="reservation-delete-booking"
                                    type={EButtonType.secondary}
                                    size={EButtonSize.small}
                                    iconPosition="left"
                                    icon={{ name: IconComponentsEnum.trash, size: ESize.sm, color: 'text-danger-600' }}
                                    text={tCommon('delete')}
                                    className="border-danger-200! text-danger-600! hover:bg-danger-25!"
                                    onClick={() => guard(onDelete)}
                                />
                            ) : null}
                        </Div>
                    ) : null}
                </DrawerScrollContent>
                <DrawerActions>
                    <FormCancelButton id="reservation-cancel" isDirty={isDirty} />
                    <Button
                        id="reservation-submit"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        text={tCommon('save')}
                        isLoading={isLoading}
                        loadingText={tCommon('saving')}
                        onClick={handleFormSubmit}
                        className="flex-1"
                    />
                </DrawerActions>
            </DrawerForm>
            {discardDialog}
            {confirmCancelStatus ? (
                <ConfirmationModal
                    overlay
                    danger
                    icon={IconComponentsEnum.alert}
                    title={t('cancelAction')}
                    description={t('cancelConfirm')}
                    submitBtnText={t('cancelAction')}
                    cancelBtnText={tCommon('return')}
                    onCancel={() => setConfirmCancelStatus(false)}
                    onSubmit={() => {
                        form.setFieldValue('status', 'CANCELLED');
                        setConfirmCancelStatus(false);
                    }}
                />
            ) : null}
        </Modal>
    );
}
