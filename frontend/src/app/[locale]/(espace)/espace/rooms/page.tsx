'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import { selectSlot, useRoomFormat } from '@/components/Organisms/Espace/espaceRooms';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { addDays } from '@/lib/date-utils';
import { getMediaUrl, isOwnMedia } from '@/lib/media-url';
import { formatMoney } from '@/lib/format';
import { dateFromKey, keyFromDate } from '@/lib/opening-calendar-api';
import {
    bookStudentRoom,
    cancelStudentRoomBooking,
    fetchStudentRooms,
    fetchStudentRoomSlots,
    STUDENT_ROOMS_QUERY_KEY,
    type StudentRoom,
    type StudentRoomBooking,
} from '@/lib/student-api';

/** Server refusals a student can meet, and the text that explains each. */
const REFUSALS = [
    [/no longer free|already reserved/, 'errors.taken'],
    [/Pay your earlier/, 'errors.unpaid'],
    [/You already have/, 'errors.limit'],
    [/days ahead/, 'errors.tooFar'],
    [/cannot be booked/, 'errors.roomClosed'],
    [/cannot be cancelled here|deposit/, 'errors.cannotCancel'],
    [/changed meanwhile|not found/, 'errors.changed'],
] as const;

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500';

function StepTitle({ step, title }: Readonly<{ step: number; title: string }>) {
    return (
        <Div className="flex items-center gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold tabular-nums text-primary-700">
                {step}
            </span>
            <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900">
                {title}
            </Label>
        </Div>
    );
}

function RoomOption({
    room,
    selected,
    onSelect,
}: Readonly<{ room: StudentRoom; selected: boolean; onSelect: () => void }>) {
    const t = useTranslations('espace.rooms');
    const src = room.imageUrl ? getMediaUrl(room.imageUrl) : '';
    return (
        <button
            type="button"
            id={`espace-room-${room.id}`}
            aria-pressed={selected}
            onClick={onSelect}
            className={twMerge(
                'flex min-h-20 w-full items-center gap-3 rounded-2xl border bg-white p-3 text-start transition-colors',
                focusRing,
                selected ? 'border-primary-500 ring-1 ring-primary-500' : 'border-gray-200 hover:border-gray-300',
            )}
        >
            <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary-25">
                {src ? (
                    <Image src={src} alt="" fill sizes="56px" className="object-cover" unoptimized={!isOwnMedia(src)} />
                ) : (
                    <Icon name={IconComponentsEnum.users} size={ESize.md} color="text-primary-600" />
                )}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold text-gray-900">{room.name}</span>
                <span className="block text-xs text-gray-500">{t('capacity', { count: room.capacity })}</span>
                <span className="mt-0.5 block text-sm font-semibold tabular-nums text-primary-700">
                    {room.pricePerHour > 0 ? t('perHour', { price: formatMoney(room.pricePerHour) }) : t('freeRoom')}
                </span>
            </span>
            {selected ? <Icon name={IconComponentsEnum.check} size={ESize.sm} color="text-primary-600" /> : null}
        </button>
    );
}

function BookingRow({ booking, onCancel }: Readonly<{ booking: StudentRoomBooking; onCancel: () => void }>) {
    const t = useTranslations('espace.rooms');
    const { day, range } = useRoomFormat();
    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            <span className="min-w-0 flex-1 basis-52">
                <span className="block break-words text-sm font-semibold text-gray-900">{booking.room.name}</span>
                <span className="block text-sm text-gray-700">
                    {day(booking.startAt)} · <bdi className="whitespace-nowrap tabular-nums">{range(booking.startAt, booking.endAt)}</bdi>
                </span>
                <span
                    className={`mt-0.5 block text-xs font-medium ${booking.isPaid ? 'text-success-700' : 'text-warning-700'}`}
                >
                    {booking.isPaid ? t('paid') : t('toPay', { price: formatMoney(booking.toPay) })}
                </span>
            </span>
            {booking.canCancel ? (
                <Button
                    id={`espace-room-cancel-${booking.id}`}
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    text={t('cancel')}
                    onClick={onCancel}
                    className="min-h-11"
                />
            ) : null}
        </li>
    );
}

/** One page: pick the room, the day and the hours, then reserve. The reception takes the payment. */
export default function EspaceRoomsPage() {
    const t = useTranslations('espace.rooms');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const { day, shortDay, time, range } = useRoomFormat();
    const [roomId, setRoomId] = useState<string | null>(null);
    const [date, setDate] = useState<string | null>(null);
    const [picked, setPicked] = useState<string[]>([]);
    const [cancelling, setCancelling] = useState<StudentRoomBooking | null>(null);

    const roomsQuery = useQuery({ queryKey: STUDENT_ROOMS_QUERY_KEY, queryFn: fetchStudentRooms });
    const data = roomsQuery.data;
    const room = data?.rooms.find((item) => item.id === roomId) ?? (data?.rooms.length === 1 ? data.rooms[0] : null);
    const chosenDate = date ?? data?.today ?? null;

    const slotsQuery = useQuery({
        queryKey: ['student-room-slots', room?.id, chosenDate],
        queryFn: () => fetchStudentRoomSlots(room!.id, chosenDate!),
        enabled: Boolean(room && chosenDate),
        // Somebody else may take an hour while this page is open.
        refetchInterval: 30_000,
    });
    const slots = useMemo(() => slotsQuery.data?.slots ?? [], [slotsQuery.data]);

    const days = useMemo(() => {
        if (!data) return [];
        const first = dateFromKey(data.today);
        return Array.from({ length: data.daysAhead + 1 }, (_, i) => addDays(first, i));
    }, [data]);

    // An hour taken meanwhile drops the choice, so the button never offers what is gone.
    const chosen = slots.filter((slot) => picked.includes(slot.startAt));
    const valid = chosen.length > 0 && chosen.length === picked.length && chosen.every((slot) => slot.free);
    const price = room && valid ? room.pricePerHour * chosen.length : 0;

    const explain = (error: Error) => {
        const key = REFUSALS.find(([pattern]) => pattern.test(error.message))?.[1];
        openToast(tCommon('error'), key ? t(key) : t('errors.failed'), { type: EToastType.ERROR });
    };
    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: STUDENT_ROOMS_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: ['student-room-slots'] });
    };

    const bookMutation = useMutation({
        mutationFn: bookStudentRoom,
        onSuccess: (booking) => {
            openToast(
                t('bookedTitle'),
                booking.price > 0 ? t('bookedBody', { price: formatMoney(booking.price) }) : t('bookedFreeBody'),
                { type: EToastType.SUCCESS },
            );
        },
        onError: explain,
        onSettled: () => {
            setPicked([]);
            refresh();
        },
    });
    const cancelMutation = useMutation({
        mutationFn: cancelStudentRoomBooking,
        onSuccess: () => openToast(tCommon('success'), t('cancelled'), { type: EToastType.SUCCESS }),
        onError: explain,
        onSettled: () => {
            setCancelling(null);
            refresh();
        },
    });

    const header = <EspacePageHeader title={t('title')} subtitle={t('subtitle')} />;
    if (roomsQuery.isLoading) {
        return (
            <Div className="mx-auto flex w-full max-w-4xl flex-col gap-5" aria-busy>
                {header}
                <Skeleton className="h-24 w-full rounded-2xl" />
                <Skeleton className="h-48 w-full rounded-2xl" />
            </Div>
        );
    }
    if (!data) {
        return (
            <Div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
                {header}
                <ErrorState message={t('loadFailed')} onRetry={() => void roomsQuery.refetch()} />
            </Div>
        );
    }

    const { bookings } = data;
    const now = new Date(roomsQuery.dataUpdatedAt).toISOString();
    const blocked = bookings.some((booking) => !booking.isPaid && booking.startAt <= now)
        ? t('errors.unpaid')
        : bookings.filter((booking) => booking.endAt > now).length >= data.maxComing
          ? t('errors.limit')
          : null;

    const togglePick = (startAt: string) => {
        const next = selectSlot(slots, picked, startAt, data.maxHours);
        if (next === null) {
            openToast(t('chooseHours'), t('maxHours', { count: data.maxHours }), { type: EToastType.INFO });
            return;
        }
        setPicked(next);
    };

    return (
        <Div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
            {header}

            {bookings.length > 0 ? (
                <section className="space-y-3">
                    <Label as="h2" variant={EVariantLabel.h5} color="text-gray-900">
                        {t('myBookings')}
                    </Label>
                    <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                        {bookings.map((booking) => (
                            <BookingRow key={booking.id} booking={booking} onCancel={() => setCancelling(booking)} />
                        ))}
                    </ul>
                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                        {t('cancelRule', { count: data.cancelHours })}
                    </Label>
                </section>
            ) : null}

            {data.rooms.length === 0 ? (
                <Div className="rounded-2xl border border-gray-200 bg-white p-6 text-center">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                        {t('noRooms')}
                    </Label>
                </Div>
            ) : blocked ? (
                <Div className="rounded-2xl border border-warning-200 bg-warning-25 p-4">
                    <Label variant={EVariantLabel.bodySmall} color="text-warning-700">
                        {blocked}
                    </Label>
                </Div>
            ) : (
                <>
                    <section className="space-y-3">
                        <StepTitle step={1} title={t('chooseRoom')} />
                        <Div className="grid gap-3 sm:grid-cols-2">
                            {data.rooms.map((item) => (
                                <RoomOption
                                    key={item.id}
                                    room={item}
                                    selected={room?.id === item.id}
                                    onSelect={() => {
                                        setRoomId(item.id);
                                        setPicked([]);
                                    }}
                                />
                            ))}
                        </Div>
                    </section>

                    {room ? (
                        <>
                            <section className="space-y-3">
                                <StepTitle step={2} title={t('chooseDay')} />
                                <Div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] laptop:flex-wrap [&::-webkit-scrollbar]:hidden">
                                    {days.map((item, index) => {
                                        const key = keyFromDate(item);
                                        const selected = key === chosenDate;
                                        const label = shortDay(item);
                                        return (
                                            <button
                                                key={key}
                                                type="button"
                                                id={`espace-room-day-${key}`}
                                                aria-pressed={selected}
                                                onClick={() => {
                                                    setDate(key);
                                                    setPicked([]);
                                                }}
                                                className={twMerge(
                                                    'flex min-h-16 min-w-18 shrink-0 snap-start flex-col items-center justify-center rounded-xl border px-3 py-2 transition-colors',
                                                    focusRing,
                                                    selected
                                                        ? 'border-primary-500 bg-primary-500 text-white'
                                                        : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300',
                                                )}
                                            >
                                                <span className={`text-xs ${selected ? 'text-white' : 'text-gray-500'}`}>
                                                    {index === 0 ? t('today') : label.weekday}
                                                </span>
                                                <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                                                    {label.day}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </Div>
                            </section>

                            <section className="space-y-3">
                                <StepTitle step={3} title={t('chooseHours')} />
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {t('hoursHint', { count: data.maxHours })}
                                </Label>
                                {slotsQuery.isLoading ? (
                                    <Skeleton className="h-28 w-full rounded-2xl" />
                                ) : !slotsQuery.data ? (
                                    <ErrorState message={t('loadFailed')} onRetry={() => void slotsQuery.refetch()} />
                                ) : slots.length === 0 ? (
                                    <Div className="rounded-2xl border border-gray-200 bg-white p-5 text-center">
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                            {t('noHours')}
                                        </Label>
                                    </Div>
                                ) : (
                                    <Div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                                        {slots.map((slot) => {
                                            const selected = slot.free && picked.includes(slot.startAt);
                                            return (
                                                <button
                                                    key={slot.startAt}
                                                    type="button"
                                                    id={`espace-room-slot-${slot.startAt}`}
                                                    disabled={!slot.free}
                                                    aria-pressed={selected}
                                                    onClick={() => togglePick(slot.startAt)}
                                                    className={twMerge(
                                                        'flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors',
                                                        focusRing,
                                                        !slot.free && 'cursor-not-allowed border-gray-100 bg-gray-100 text-gray-500',
                                                        slot.free && !selected && 'border-gray-200 bg-white text-gray-900 hover:border-primary-300',
                                                        selected && 'border-primary-500 bg-primary-500 text-white',
                                                    )}
                                                >
                                                    <bdi
                                                        className={`text-sm font-semibold tabular-nums ${slot.free ? '' : 'line-through'}`}
                                                    >
                                                        {time(slot.startAt)}
                                                    </bdi>
                                                    <span className="text-xs">{slot.free ? t('free') : t('taken')}</span>
                                                </button>
                                            );
                                        })}
                                    </Div>
                                )}
                            </section>

                            {/* Stays in view above the phone's bottom bar while the hours scroll. */}
                            <Div className="sticky bottom-24 z-10 rounded-2xl border border-gray-200 bg-white p-4 shadow-lg tablet:bottom-4">
                                <Label
                                    variant={EVariantLabel.bodySmall}
                                    color={valid ? 'text-gray-900' : 'text-gray-500'}
                                    className="mb-3 block"
                                >
                                    {valid ? (
                                        <>
                                            {room.name} · {day(chosen[0].startAt)} ·{' '}
                                            <bdi className="whitespace-nowrap tabular-nums">
                                                {range(chosen[0].startAt, chosen[chosen.length - 1].endAt)}
                                            </bdi>
                                        </>
                                    ) : (
                                        t('pickFirst')
                                    )}
                                </Label>
                                <Button
                                    id="espace-room-book"
                                    type={EButtonType.primary}
                                    size={EButtonSize.medium}
                                    text={price > 0 ? t('book', { price: formatMoney(price) }) : t('bookEmpty')}
                                    disabled={!valid}
                                    isLoading={bookMutation.isPending}
                                    loadingText={tCommon('processing')}
                                    onClick={() => {
                                        if (bookMutation.isPending) return;
                                        bookMutation.mutate({
                                            roomId: room.id,
                                            date: chosenDate!,
                                            startAt: chosen[0].startAt,
                                            hours: chosen.length,
                                        });
                                    }}
                                    className="min-h-12 w-full"
                                />
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-2 block text-center">
                                    {room.pricePerHour > 0 ? t('payHint') : t('freeRoom')}
                                </Label>
                            </Div>
                        </>
                    ) : null}
                </>
            )}

            {cancelling ? (
                <ConfirmationModal
                    overlay
                    danger
                    icon={IconComponentsEnum.alert}
                    title={t('cancelTitle')}
                    description={t('cancelBody')}
                    itemName={`${cancelling.room.name} · ${day(cancelling.startAt)} · ${range(cancelling.startAt, cancelling.endAt)}`}
                    cancelBtnText={tCommon('return')}
                    submitBtnText={t('cancelConfirm')}
                    isLoading={cancelMutation.isPending}
                    onCancel={() => setCancelling(null)}
                    onSubmit={() => cancelMutation.mutate(cancelling.id)}
                />
            ) : null}
        </Div>
    );
}
