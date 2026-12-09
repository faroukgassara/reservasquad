'use client';

import { useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { EButtonSize, EButtonType, EVariantLabel } from '@/Enum/Enum';
import {
    addDays,
    formatDayLabel,
    formatTime,
    formatWeekdayShort,
    isSameDay,
    startOfWeek,
    toIsoDateKey,
} from '@/lib/date-utils';
import { AddDayButton, SkeletonSlot } from './CalendarSlots';
import type { CalendarEventBase } from './EventCard';
import { getEventAccent, type CalendarColorBy } from '@/lib/calendar-event-colors';
import type { ReservationRecord } from '@/lib/reservation-api';

export interface MonthViewProps<T extends CalendarEventBase = CalendarEventBase> {
    days: Date[];
    monthStart?: Date;
    nextMonth?: Date;
    eventsByDay: Map<string, T[]>;
    today: Date;
    anchor?: Date;
    locale: string;
    isLoading?: boolean;
    canManage?: boolean | ((day: Date) => boolean);
    addDayLabel?: string;
    weekdayHeaders?: string[];
    eventsCountLabel?: (count: number) => string;
    moreEventsLabel?: (count: number) => string;
    onAddDay?: (day: Date) => void;
    onCellClick?: (day: Date) => void;
    onSelectDay?: (day: Date) => void;
    // Drag & drop support
    dragOverKey?: string | null;
    onDayDragOver?: (day: Date, e: DragEvent) => void;
    onDayDragLeave?: (day: Date, e: DragEvent) => void;
    onDayDrop?: (day: Date, e: DragEvent) => void;
    onEventDragStart?: (event: T, e: DragEvent) => void;
    onEventDragEnd?: () => void;
    // Event chip rendering or default props
    renderEventChip?: (event: T) => ReactNode;
    colorBy?: CalendarColorBy;
    colorLabels?: { paid: string; unpaid: string; noProfessor: string };
    onEditEvent?: (event: T) => void;
    maxPreview?: number;
    /** Time range of the dragged booking, previewed on the day under the pointer. */
    ghostLabel?: string | null;
    /** On phones the cells show dots only and the tapped day is listed below with this. */
    renderDayList?: (day: Date, events: T[]) => ReactNode;
}

export default function MonthView<T extends CalendarEventBase = CalendarEventBase>({
    days,
    monthStart,
    nextMonth,
    eventsByDay,
    today,
    anchor,
    locale,
    isLoading = false,
    canManage = false,
    addDayLabel,
    weekdayHeaders,
    eventsCountLabel,
    moreEventsLabel,
    onAddDay,
    onCellClick,
    onSelectDay,
    dragOverKey,
    onDayDragOver,
    onDayDragLeave,
    onDayDrop,
    onEventDragStart,
    onEventDragEnd,
    renderEventChip,
    colorBy,
    colorLabels,
    onEditEvent,
    maxPreview = 3,
    ghostLabel,
    renderDayList,
}: Readonly<MonthViewProps<T>>) {
    const isPhone = useMediaQuery('(max-width: 639px)');
    const compact = Boolean(renderDayList) && isPhone;
    const [pickedKey, setPickedKey] = useState<string | null>(null);
    const selectedDay =
        days.find((day) => day.toDateString() === pickedKey) ??
        days.find((day) => anchor && isSameDay(day, anchor)) ??
        days[0];

    const headers =
        weekdayHeaders ??
        Array.from({ length: 7 }, (_, i) =>
            formatWeekdayShort(addDays(startOfWeek(new Date()), i), locale),
        );

    return (
        <Div>
            <Div className="grid grid-cols-7 border-b border-gray-100 bg-gray-25 sm:sticky sm:top-[4.5rem] sm:z-10 lg:top-[4.75rem]">
                {headers.map((label) => (
                    <Div key={label} className="px-2 py-2.5 text-center">
                        <Label
                            variant={EVariantLabel.caption}
                            color="text-gray-600"
                            className="font-semibold capitalize"
                        >
                            {label}
                        </Label>
                    </Div>
                ))}
            </Div>
            <Div className="grid grid-cols-7">
                {days.map((day) => {
                    const inMonth =
                        !monthStart || !nextMonth || (day >= monthStart && day < nextMonth);
                    const dayEvents = eventsByDay.get(day.toDateString()) ?? [];
                    const isToday = isSameDay(day, today);
                    const isPast = !isToday && day < today;
                    const dayNumberColor = !inMonth ? 'text-gray-300' : isPast ? 'text-gray-400' : 'text-gray-700';
                    const dayManageable =
                        typeof canManage === 'function' ? canManage(day) : Boolean(canManage);
                    const dayKey = day.toDateString();
                    const isDragOver = dragOverKey === dayKey;

                    return (
                        <Div
                            key={day.toISOString()}
                            data-cal-day={dayKey}
                            tabIndex={anchor && isSameDay(day, anchor) ? 0 : -1}
                            aria-label={
                                eventsCountLabel
                                    ? `${formatDayLabel(day, locale)} · ${eventsCountLabel(dayEvents.length)}`
                                    : formatDayLabel(day, locale)
                            }
                            aria-current={isToday ? 'date' : undefined}
                            onDragOver={onDayDragOver ? (e) => onDayDragOver(day, e) : undefined}
                            onDragLeave={onDayDragLeave ? (e) => onDayDragLeave(day, e) : undefined}
                            onDrop={onDayDrop ? (e) => onDayDrop(day, e) : undefined}
                            className={`group min-h-28 border-b border-e border-gray-100 p-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400 ${
                                onCellClick && dayManageable ? 'cursor-pointer' : ''
                            } ${compact ? 'min-h-14 cursor-pointer p-1' : ''} ${
                                compact && isSameDay(day, selectedDay) ? 'ring-2 ring-inset ring-primary-500' : ''
                            } ${
                                isDragOver
                                    ? 'bg-primary-25/80 ring-2 ring-inset ring-primary-400'
                                    : !inMonth
                                      ? 'bg-gray-25/70'
                                      : isPast
                                        ? 'bg-gray-25'
                                        : 'bg-white hover:bg-primary-25/60'
                            }`}
                            onClick={compact ? () => setPickedKey(dayKey) : onCellClick ? () => onCellClick(day) : undefined}
                        >
                            <Div className="mb-1.5 flex items-center justify-between">
                                {onSelectDay ? (
                                    <button
                                        type="button"
                                        onClick={(e: MouseEvent) => {
                                            e.stopPropagation();
                                            if (compact) setPickedKey(dayKey);
                                            else onSelectDay(day);
                                        }}
                                        aria-pressed={compact ? isSameDay(day, selectedDay) : undefined}
                                        aria-label={formatDayLabel(day, locale)}
                                        className={`flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
                                            isToday
                                                ? 'bg-accent-500 text-white'
                                                : 'hover:bg-gray-100'
                                        }`}
                                    >
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color={isToday ? 'text-white' : dayNumberColor}
                                            className="font-semibold"
                                        >
                                            {day.getDate()}
                                        </Label>
                                    </button>
                                ) : isToday ? (
                                    <Div className="flex size-6 items-center justify-center rounded-full bg-accent-500">
                                        <Label
                                            variant={EVariantLabel.caption}
                                            color="text-white"
                                            className="font-semibold"
                                        >
                                            {day.getDate()}
                                        </Label>
                                    </Div>
                                ) : (
                                    <Label
                                        variant={EVariantLabel.caption}
                                        color={dayNumberColor}
                                        className="font-semibold"
                                    >
                                        {day.getDate()}
                                    </Label>
                                )}
                                {dayManageable && onAddDay && inMonth && !compact ? (
                                    <AddDayButton
                                        onClick={() => onAddDay(day)}
                                        ariaLabel={addDayLabel ?? 'Add'}
                                    />
                                ) : null}
                            </Div>
                            {compact ? (
                                <Div className="flex flex-wrap justify-center gap-0.5">
                                    {dayEvents.slice(0, 4).map((event) => (
                                        <span
                                            key={event.id || event.key}
                                            aria-hidden="true"
                                            className={`size-1.5 rounded-full ${
                                                colorBy && colorLabels
                                                    ? getEventAccent(event as unknown as ReservationRecord, colorBy, colorLabels).dotClass
                                                    : 'bg-primary-500'
                                            }`}
                                        />
                                    ))}
                                </Div>
                            ) : (
                            <Div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                                {isDragOver && ghostLabel ? (
                                    <div
                                        aria-hidden="true"
                                        className="mb-2 rounded-lg border-2 border-dashed border-primary-400 bg-primary-25 px-2 py-1.5 text-center text-xs font-semibold text-primary-700 tabular-nums"
                                    >
                                        {ghostLabel}
                                    </div>
                                ) : null}
                                {isLoading ? (
                                    <SkeletonSlot variant="chip" count={2} />
                                ) : (
                                    <>
                                        {dayEvents.slice(0, maxPreview).map((event) => {
                                            if (renderEventChip) {
                                                return (
                                                    <div key={event.id || event.key}>
                                                        {renderEventChip(event)}
                                                    </div>
                                                );
                                            }

                                            const accent =
                                                colorBy && colorLabels
                                                    ? getEventAccent(
                                                          event as unknown as ReservationRecord,
                                                          colorBy,
                                                          colorLabels,
                                                      )
                                                    : {
                                                          dotClass:
                                                              event.mine === false
                                                                  ? 'bg-gray-300'
                                                                  : 'bg-primary-500',
                                                      };

                                            const roomTitle =
                                                event.room?.name ||
                                                event.roomName ||
                                                event.title ||
                                                '';

                                            return (
                                                <Div
                                                    key={event.id || event.key}
                                                    role={onEditEvent ? 'button' : undefined}
                                                    tabIndex={onEditEvent ? 0 : undefined}
                                                    onKeyDown={
                                                        onEditEvent
                                                            ? (e: KeyboardEvent<HTMLDivElement>) => {
                                                                  if (e.key !== 'Enter' && e.key !== ' ') return;
                                                                  e.preventDefault();
                                                                  e.stopPropagation();
                                                                  onEditEvent(event);
                                                              }
                                                            : undefined
                                                    }
                                                    draggable={
                                                        dayManageable && Boolean(onEventDragStart)
                                                    }
                                                    className={`flex items-center gap-1.5 rounded px-1 py-0.5 transition-colors hover:bg-gray-50 ${
                                                        dayManageable && onEventDragStart
                                                            ? 'cursor-grab active:cursor-grabbing'
                                                            : ''
                                                    } ${onEditEvent ? 'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500' : ''}`}
                                                    onDragStart={
                                                        onEventDragStart
                                                            ? (e: DragEvent) =>
                                                                  onEventDragStart(event, e)
                                                            : undefined
                                                    }
                                                    onDragEnd={onEventDragEnd}
                                                    onClick={
                                                        onEditEvent
                                                            ? (e: MouseEvent) => {
                                                                  e.stopPropagation();
                                                                  onEditEvent(event);
                                                              }
                                                            : undefined
                                                    }
                                                >
                                                    <Div
                                                        className={`size-1.5 shrink-0 rounded-full ${accent.dotClass}`}
                                                    />
                                                    <Label
                                                        variant={EVariantLabel.caption}
                                                        color={
                                                            event.mine === false
                                                                ? 'text-gray-400'
                                                                : 'text-gray-700'
                                                        }
                                                        className="block truncate"
                                                    >
                                                        {formatTime(event.startAt, locale)} –{' '}
                                                        {formatTime(event.endAt, locale)}{' '}
                                                        {roomTitle}
                                                    </Label>
                                                </Div>
                                            );
                                        })}
                                        {dayEvents.length > maxPreview ? (
                                            <Button
                                                id={`cal-more-${toIsoDateKey(day)}`}
                                                type={EButtonType.tertiary}
                                                size={EButtonSize.small}
                                                text={
                                                    moreEventsLabel
                                                        ? moreEventsLabel(
                                                              dayEvents.length - maxPreview,
                                                          )
                                                        : `+${dayEvents.length - maxPreview}`
                                                }
                                                aria-label={`${
                                                    moreEventsLabel
                                                        ? moreEventsLabel(
                                                              dayEvents.length - maxPreview,
                                                          )
                                                        : `+${dayEvents.length - maxPreview}`
                                                } — ${formatDayLabel(day, locale)}`}
                                                className="h-auto w-fit px-1 py-0.5 text-xs text-gray-500 hover:text-primary-600"
                                                onClick={(e: MouseEvent) => {
                                                    e.stopPropagation();
                                                    onSelectDay?.(day);
                                                }}
                                            />
                                        ) : null}
                                    </>
                                )}
                            </Div>
                            )}
                        </Div>
                    );
                })}
            </Div>
            {compact && selectedDay ? renderDayList?.(selectedDay, eventsByDay.get(selectedDay.toDateString()) ?? []) : null}
        </Div>
    );
}
