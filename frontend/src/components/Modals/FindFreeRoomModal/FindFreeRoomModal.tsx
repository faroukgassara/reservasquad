'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Modal from '@/components/Primitives/Modal/Modal';
import { DrawerActions, DrawerForm, DrawerScrollContent } from '@/components/Primitives/DrawerLayout/DrawerLayout';
import Label from '@/components/Primitives/Label/Label';
import Div from '@/components/Primitives/Div/Div';
import Button from '@/components/Primitives/Button/Button';
import DateTimeField from '@/components/Primitives/DatePicker/DateTimeField';
import { useCurrentModal } from '@/contexts/ModalContext';
import { EButtonSize, EButtonType, EVariantLabel } from '@/Enum/Enum';
import {
    fetchAvailability,
    formatMoney,
    type AvailabilityRoom,
} from '@/lib/reservation-api';
import { formatDateTimeNumeric } from '@/lib/date-utils';

export type FindFreeRoomSelection = {
    roomId: string;
    startAt: string;
    endAt: string;
};

interface FindFreeRoomModalProps {
    onSelect: (selection: FindFreeRoomSelection) => void;
    /** Prefill local `YYYY-MM-DDTHH:mm` values when opened from a calendar day. */
    defaultStartAt?: string;
    defaultEndAt?: string;
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

function toLocalInputValue(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultRange(): { startAt: string; endAt: string } {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    const end = new Date(start);
    end.setHours(end.getHours() + 1);
    return { startAt: toLocalInputValue(start), endAt: toLocalInputValue(end) };
}

function localInputToIso(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        throw new TypeError('Invalid date');
    }
    return date.toISOString();
}

function ResultsList({
    rooms,
    emptyLabel,
    resultsLabel,
    capacityLabel,
    estimatedLabel,
    bookLabel,
    onBook,
}: Readonly<{
    rooms: AvailabilityRoom[];
    emptyLabel: string;
    resultsLabel: string;
    capacityLabel: (count: number) => string;
    estimatedLabel: (price: number) => string;
    bookLabel: string;
    onBook: (room: AvailabilityRoom) => void;
}>) {
    if (rooms.length === 0) {
        return (
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                {emptyLabel}
            </Label>
        );
    }

    return (
        <Div className="space-y-2">
            <Label variant={EVariantLabel.bodySmall} color="text-gray-600">
                {resultsLabel}
            </Label>
            {rooms.map((room) => (
                <Div
                    key={room.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3"
                >
                    <Div className="min-w-0">
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color="text-gray-900"
                            className="font-medium me-1"
                        >
                            {room.name}
                        </Label>
                        <Label
                            variant={EVariantLabel.caption}
                            color="text-gray-500"
                            className="mt-0.5 block"
                        >
                            {capacityLabel(room.capacity)}
                            {' · '}
                            {estimatedLabel(room.estimatedPrice)}
                        </Label>
                    </Div>
                    <Button
                        id={`find-room-book-${room.id}`}
                        type={EButtonType.primary}
                        size={EButtonSize.small}
                        text={bookLabel}
                        onClick={() => onBook(room)}
                    />
                </Div>
            ))}
        </Div>
    );
}

export default function FindFreeRoomModal({
    onSelect,
    defaultStartAt,
    defaultEndAt,
}: Readonly<FindFreeRoomModalProps>) {
    const t = useTranslations('admin.reservations');
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();

    const initial = useMemo(() => {
        if (defaultStartAt && defaultEndAt) {
            return { startAt: defaultStartAt, endAt: defaultEndAt };
        }
        return defaultRange();
    }, [defaultStartAt, defaultEndAt]);

    const [startAt, setStartAt] = useState(initial.startAt);
    const [endAt, setEndAt] = useState(initial.endAt);
    // Searching starts on demand (or at once with a prefilled range); the results then follow the fields.
    const [searched, setSearched] = useState(Boolean(defaultStartAt && defaultEndAt));

    const start = new Date(startAt);
    const end = new Date(endAt);
    const isComplete = !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime());
    const isValidRange = isComplete && end > start;

    const search = useQuery({
        queryKey: ['find-free-room', startAt, endAt],
        queryFn: () => fetchAvailability({ startAt: localInputToIso(startAt), endAt: localInputToIso(endAt) }),
        enabled: searched && isValidRange,
        staleTime: 0,
        gcTime: 0,
    });

    let error = '';
    if (searched && !isComplete) error = t('findRoomRangeRequired');
    else if (searched && !isValidRange) {
        error = t('endAfterStart', { start: formatDateTimeNumeric(startAt), end: formatDateTimeNumeric(endAt) });
    } else if (search.isError) error = search.error.message;
    const rooms = searched && isValidRange ? search.data?.rooms : undefined;

    const runSearch = () => {
        if (searched && isValidRange) void search.refetch();
        else setSearched(true);
    };

    /** Moving the start keeps the length of the slot. */
    const changeStart = (value: string) => {
        const nextStart = new Date(value);
        if (isValidRange && !Number.isNaN(nextStart.getTime())) {
            setEndAt(toLocalInputValue(new Date(nextStart.getTime() + (end.getTime() - start.getTime()))));
        }
        setStartAt(value);
    };

    return (
        <Modal
            title={t('findRoomTitle')}
            subTitle={t('findRoomSubtitle')}
            canClose
            canCloseOnClickOutisde
            isDrawer
        >
            <DrawerForm
                onSubmit={(event) => {
                    event.preventDefault();
                    runSearch();
                }}
            >
                <DrawerScrollContent>
                    <DateTimeField
                        id="find-room-start"
                        label={t('startAt')}
                        value={startAt}
                        onChange={changeStart}
                    />
                    <DateTimeField
                        id="find-room-end"
                        label={t('endAt')}
                        value={endAt}
                        onChange={setEndAt}
                    />

                    {error ? (
                        <Label variant={EVariantLabel.bodySmall} color="text-danger-600">
                            {error}
                        </Label>
                    ) : null}

                    {rooms ? (
                        <ResultsList
                            rooms={rooms}
                            emptyLabel={t('findRoomEmpty')}
                            resultsLabel={t('findRoomResults', { count: rooms.length })}
                            capacityLabel={(count) => t('findRoomCapacity', { count })}
                            estimatedLabel={(price) =>
                                t('findRoomEstimated', { price: formatMoney(price) })
                            }
                            bookLabel={t('findRoomBook')}
                            onBook={(room) => {
                                onSelect({
                                    roomId: room.id,
                                    startAt,
                                    endAt,
                                });
                            }}
                        />
                    ) : null}
                </DrawerScrollContent>

                <DrawerActions>
                    <Button
                        id="find-room-cancel"
                        type={EButtonType.tertiary}
                        size={EButtonSize.medium}
                        text={tCommon('cancel')}
                        onClick={closeModal}
                        className="flex-1"
                    />
                    <Button
                        id="find-room-search"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        text={t('findRoomSearch')}
                        isLoading={search.isFetching}
                        loadingText={tCommon('searching')}
                        onClick={runSearch}
                        className="flex-1"
                    />
                </DrawerActions>
            </DrawerForm>
        </Modal>
    );
}
