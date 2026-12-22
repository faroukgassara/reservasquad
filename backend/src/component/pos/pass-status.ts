import { Prisma } from 'src/generated/prisma/client';
import { EPSILON, periodEnd, tunisDateOnly } from './pos.utils';
import { linkAppRenewals } from './renewal-link';

/** Opening and closing a pass as its money comes and goes. Call inside the transaction that moves the money. */
type Tx = Prisma.TransactionClient;

/** The till may still collect the evening's passes after midnight: until then it is the day before. */
const NIGHT_ENDS_AT_HOUR = 6;

/**
 * Waiting passes become active. One that should have started already starts today instead, so the
 * client gets every day paid for; not if it was active before (refunded, then collected again).
 * Returns the passes it activated: only a waiting one, a cancelled pass stays cancelled.
 */
export async function activatePasses(tx: Tx, ids: string[], now = new Date()): Promise<string[]> {
  if (ids.length === 0) return [];
  const waiting = await tx.subscription.findMany({
    where: { id: { in: ids }, status: 'DRAFT' },
    select: { id: true, startDate: true, duration: true, unit: true, activatedAt: true },
  });
  // Before the dates move: the link is found by the day the previous pass ends.
  await linkAppRenewals(tx, waiting.map((pass) => pass.id));
  const today = tunisDateOnly(new Date(now.getTime() - NIGHT_ENDS_AT_HOUR * 60 * 60 * 1000));
  for (const pass of waiting) {
    const late = !pass.activatedAt && pass.startDate < today;
    await tx.subscription.update({
      where: { id: pass.id },
      data: {
        status: 'ACTIVE',
        activatedAt: now,
        ...(late && { startDate: today, endDate: periodEnd(today, pass.duration, pass.unit) }),
      },
    });
  }
  return waiting.map((pass) => pass.id);
}

/**
 * Nothing is paid any more on these passes: they wait at the till again and no longer open the
 * door. `activatedAt` stays, so collecting them again gives no extra days.
 */
export async function closeUnpaidPasses(tx: Tx, ids: (string | null | undefined)[]): Promise<void> {
  const known = ids.filter((id): id is string => Boolean(id));
  if (known.length === 0) return;
  await tx.subscription.updateMany({
    where: { id: { in: known }, status: 'ACTIVE', amountPaid: { lte: EPSILON } },
    data: { status: 'DRAFT' },
  });
}
