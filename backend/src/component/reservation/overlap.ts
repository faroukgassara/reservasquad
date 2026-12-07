import { ConflictException } from '@nestjs/common';

/**
 * The database refuses overlapping live bookings (trigger in reservation_no_overlap). This happens
 * only when two requests race past the app's own check, and reads the same as that check.
 */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  Reservation_room_no_overlap: 'This room is already reserved for the selected time range',
  Reservation_professor_no_overlap: 'This professor is already booked for the selected time range',
};

export function overlapConflict(error: unknown): ConflictException | null {
  const e = error as { message?: unknown; cause?: { originalMessage?: unknown }; meta?: unknown } | null;
  const text = `${String(e?.message)} ${String(e?.cause?.originalMessage)} ${JSON.stringify(e?.meta ?? null)}`;
  const name = Object.keys(CONSTRAINT_MESSAGES).find((constraint) => text.includes(constraint));
  return name ? new ConflictException(CONSTRAINT_MESSAGES[name]) : null;
}

/** Runs a booking write and turns the database's refusal into a normal "already reserved" answer. */
export async function refusingOverlaps<T>(write: () => PromiseLike<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    throw overlapConflict(error) ?? error;
  }
}
