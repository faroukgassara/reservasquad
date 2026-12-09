'use client';

import { useMemo } from 'react';
import { twMerge } from 'tailwind-merge';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { EVariantLabel } from '@/Enum/Enum';
import type { ReservationRecord } from '@/lib/reservation-api';

interface DayRoomTimelineProps {
    day: Date;
    events: ReservationRecord[];
    locale: string;
    isToday: boolean;
    noProfessorLabel: string;
    onEdit?: (event: ReservationRecord) => void;
}

interface Booking {
    event: ReservationRecord;
    startMin: number;
    endMin: number;
    name: string;
    fullName: string;
}

function minutesOf(date: Date): number {
    return date.getHours() * 60 + date.getMinutes();
}

function dayKey(date: Date): number {
    return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

function formatMinute(total: number, locale: string): string {
    const base = new Date();
    base.setHours(Math.floor(total / 60), total % 60, 0, 0);
    return base.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function personLabel(event: ReservationRecord, noProfessorLabel: string): { name: string; fullName: string } {
    const first = event.professor?.firstName?.trim();
    const last = event.professor?.lastName?.trim();
    const fullName = [first, last].filter(Boolean).join(' ');
    if (fullName) return { name: first || fullName, fullName };
    if (event.title?.trim()) return { name: event.title.trim(), fullName: event.title.trim() };
    return { name: noProfessorLabel, fullName: noProfessorLabel };
}

export default function DayRoomTimeline({
    day,
    events,
    locale,
    isToday,
    noProfessorLabel,
    onEdit,
}: Readonly<DayRoomTimelineProps>) {
    const model = useMemo(() => {
        const dayStart = new Date(day);
        dayStart.setHours(0, 0, 0, 0);
        const dayEndMin = 24 * 60;

        const bookings: Booking[] = [];
        for (const event of events) {
            if (event.status === 'CANCELLED') continue;
            const start = new Date(event.startAt);
            const end = new Date(event.endAt);
            const startMin = dayKey(start) < dayKey(dayStart) ? 0 : minutesOf(start);
            const endMin = dayKey(end) > dayKey(dayStart) ? dayEndMin : minutesOf(end);
            if (endMin <= startMin) continue;
            bookings.push({ event, startMin, endMin, ...personLabel(event, noProfessorLabel) });
        }
        if (bookings.length === 0) return null;

        const domainStart = Math.min(...bookings.map((b) => b.startMin));
        const domainEnd = Math.max(...bookings.map((b) => b.endMin));
        const span = Math.max(domainEnd - domainStart, 60);
        const toPct = (minute: number) => ((minute - domainStart) / span) * 100;

        const tickSet = new Set<number>();
        for (const booking of bookings) {
            tickSet.add(booking.startMin);
            tickSet.add(booking.endMin);
        }
        const ticks = [...tickSet].sort((a, b) => a - b);

        const rooms = new Map<string, { id: string; name: string; bookings: Booking[] }>();
        for (const booking of bookings) {
            const id = booking.event.roomId;
            const name = booking.event.room?.name ?? '—';
            const row = rooms.get(id) ?? { id, name, bookings: [] };
            row.bookings.push(booking);
            rooms.set(id, row);
        }
        const rows = [...rooms.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
        for (const row of rows) row.bookings.sort((a, b) => a.startMin - b.startMin);

        const now = new Date();
        const nowMin = minutesOf(now);
        const showNow = isToday && nowMin > domainStart && nowMin < domainEnd;

        return { toPct, ticks, rows, showNow, nowMin, span };
    }, [day, events, isToday, locale, noProfessorLabel]);

    if (!model) return null;

    return (
        <Div className="space-y-4 overflow-x-auto" onClick={(event) => event.stopPropagation()}>
            <Div style={{ minWidth: Math.max(280, model.span) }} className="space-y-4">
                {model.rows.map((row) => (
                    <Div key={row.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-end gap-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="mb-1.5 truncate">
                            {row.name}
                        </Label>
                        <Div className="relative">
                            {model.ticks.map((tick) => {
                                const at = model.toPct(tick);
                                return (
                                    <Div
                                        key={`${row.id}-${tick}`}
                                        className={twMerge(
                                            'absolute top-0',
                                            at <= 8 ? 'translate-x-0' : at >= 92 ? '-translate-x-full rtl:translate-x-full' : '-translate-x-1/2 rtl:translate-x-1/2',
                                        )}
                                        style={{ insetInlineStart: `${at}%` }}
                                    >
                                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="tabular-nums">
                                            {formatMinute(tick, locale)}
                                        </Label>
                                    </Div>
                                );
                            })}
                            <Div className="relative mt-5 h-8">
                                <Div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200" />
                                {model.showNow ? (
                                    <Div
                                        className="absolute top-1 bottom-1 z-20 w-0.5 rounded-full bg-gray-900"
                                        style={{ insetInlineStart: `${model.toPct(model.nowMin)}%` }}
                                    />
                                ) : null}
                                {row.bookings.map((booking) => {
                                    const left = model.toPct(booking.startMin);
                                    const width = Math.max(model.toPct(booking.endMin) - left, 0);
                                    const range = `${formatMinute(booking.startMin, locale)} – ${formatMinute(booking.endMin, locale)}`;
                                    return (
                                        <button
                                            key={booking.event.id}
                                            type="button"
                                            title={`${booking.fullName} · ${range}`}
                                            aria-label={`${booking.fullName} · ${range}`}
                                            disabled={!onEdit}
                                            onClick={() => onEdit?.(booking.event)}
                                            className={twMerge(
                                                'absolute top-0 z-10 flex h-8 items-center justify-center overflow-hidden rounded-lg px-2',
                                                'enabled:cursor-pointer disabled:opacity-100',
                                                booking.event.isPaid
                                                    ? 'bg-primary-600 enabled:hover:bg-primary-700'
                                                    : 'bg-accent-500 enabled:hover:bg-accent-600',
                                            )}
                                            style={{ insetInlineStart: `${left}%`, width: `${width}%` }}
                                        >
                                            <Label variant={EVariantLabel.bodySmall} color="text-white" className="truncate">
                                                {booking.name}
                                            </Label>
                                        </button>
                                    );
                                })}
                            </Div>
                        </Div>
                    </Div>
                ))}
            </Div>
        </Div>
    );
}
