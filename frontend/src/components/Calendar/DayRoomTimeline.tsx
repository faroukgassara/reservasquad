'use client';

import { useMemo } from 'react';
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
        <Div className="space-y-8 overflow-x-auto pb-2" onClick={(event) => event.stopPropagation()}>
            <Div style={{ minWidth: Math.max(640, model.span * 1.6) }} className="space-y-8">
                {model.rows.map((row) => (
                    <Div key={row.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-4">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="pt-6 font-semibold">
                            {row.name}
                        </Label>
                        <Div className="relative mx-6 h-16">
                            {model.ticks.map((tick) => (
                                <Div
                                    key={`${row.id}-${tick}`}
                                    className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                                    style={{ left: `${model.toPct(tick)}%` }}
                                >
                                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="tabular-nums">
                                        {formatMinute(tick, locale)}
                                    </Label>
                                    <Div className="mt-0.5 h-2 w-px bg-gray-900" />
                                </Div>
                            ))}
                            <Div className="absolute inset-x-0 top-7 border-t-2 border-gray-900" />
                            {model.showNow ? (
                                <Div
                                    className="absolute top-5 h-6 w-0.5 bg-accent-500"
                                    style={{ left: `${model.toPct(model.nowMin)}%` }}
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
                                        className="absolute top-8 flex h-7 items-center justify-center overflow-hidden px-1 enabled:cursor-pointer disabled:opacity-100"
                                        style={{ left: `${left}%`, width: `${width}%` }}
                                    >
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color={booking.event.isPaid ? 'text-gray-900' : 'text-accent-600'}
                                            className="truncate font-medium"
                                        >
                                            {booking.name}
                                        </Label>
                                    </button>
                                );
                            })}
                        </Div>
                    </Div>
                ))}
            </Div>
        </Div>
    );
}
