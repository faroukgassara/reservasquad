import type { Prisma } from 'src/generated/prisma/client';

export const MESSAGE_MAX = 1000;
export const MESSAGE_KEEP_MS = 90 * 24 * 3_600_000;
/** New people a student can write to in a day. */
export const REQUESTS_PER_DAY = 5;
export const MESSAGES_PER_MINUTE = 30;
/** What staff read with a reported message. */
export const REPORT_CONTEXT = 10;

export function cleanMessage(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The smaller id is always side A, so two students have one conversation whoever starts it. */
export function pairOf(one: string, other: string) {
  return one < other ? { clientAId: one, clientBId: other } : { clientAId: other, clientBId: one };
}

type Sides = { clientAId: string; clientBId: string; readAtA: Date | null; readAtB: Date | null };

export const otherSide = (row: Pick<Sides, 'clientAId' | 'clientBId'>, me: string) =>
  row.clientAId === me ? row.clientBId : row.clientAId;

export const readAtOf = (row: Sides, me: string) => (row.clientAId === me ? row.readAtA : row.readAtB);

export const readMark = (row: Pick<Sides, 'clientAId'>, me: string, at: Date): Prisma.ConversationUpdateInput =>
  row.clientAId === me ? { readAtA: at } : { readAtB: at };

export type ConversationState = 'open' | 'request' | 'waiting';

export function stateFor(row: { acceptedAt: Date | null; startedById: string }, me: string): ConversationState {
  if (row.acceptedAt) return 'open';
  return row.startedById === me ? 'waiting' : 'request';
}
