import type { TimeRange } from '../opening-calendar/opening-calendar.rules';
import { tunisWallClock } from './tunis-time';

/** Rooms are booked by whole hours, a few in a row, over the coming days. */
export const ROOM_MAX_HOURS = 4;
export const ROOM_DAYS_AHEAD = 14;
export const ROOM_MAX_COMING = 2;
export const ROOM_CANCEL_HOURS = 2;

const HOUR_MS = 3_600_000;

interface Interval {
  startAt: Date;
  endAt: Date;
}

export interface RoomSlot extends Interval {
  free: boolean;
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The hours of a Tunis day that have not started, and whether each is free. */
export function buildSlots(date: string, ranges: TimeRange[], busy: Interval[], now: Date): RoomSlot[] {
  const [year, month, day] = date.split('-').map(Number);
  const slots: RoomSlot[] = [];
  for (const range of [...ranges].sort((a, b) => minutes(a.opens) - minutes(b.opens))) {
    const opens = minutes(range.opens);
    // Closing earlier than opening runs past midnight, and belongs to the day it starts.
    const closes = minutes(range.closes) <= opens ? minutes(range.closes) + 24 * 60 : minutes(range.closes);
    for (let at = opens; at + 60 <= closes; at += 60) {
      const startAt = tunisWallClock(year, month - 1, day, 0, at);
      if (startAt <= now) continue;
      const endAt = new Date(startAt.getTime() + HOUR_MS);
      slots.push({ startAt, endAt, free: !busy.some((taken) => taken.startAt < endAt && taken.endAt > startAt) });
    }
  }
  return slots;
}

/** The booking made of `hours` free hours in a row from `startAt`; null when that is not possible. */
export function pickSlots(slots: RoomSlot[], startAt: Date, hours: number): Interval | null {
  const first = slots.findIndex((slot) => slot.startAt.getTime() === startAt.getTime());
  if (first < 0) return null;
  const chosen = slots.slice(first, first + hours);
  if (chosen.length !== hours || chosen.some((slot) => !slot.free)) return null;
  const endAt = chosen[chosen.length - 1].endAt;
  // A break in the opening hours leaves a gap between two slots.
  if (endAt.getTime() - startAt.getTime() !== hours * HOUR_MS) return null;
  return { startAt, endAt };
}

/** Until two hours before, while nothing is paid: giving money back is for the reception. */
export function canStudentCancel(startAt: Date, paid: number, now: Date): boolean {
  return paid <= 0 && startAt.getTime() - now.getTime() >= ROOM_CANCEL_HOURS * HOUR_MS;
}
