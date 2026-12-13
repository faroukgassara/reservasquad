import { Prisma } from 'src/generated/prisma/client';
import { addDays, ESPACE_ENTER_NOTE } from './pos.utils';

const NOT_A_DAY_PASS = { NOT: { duration: 1, unit: 'DAY' } } satisfies Prisma.SubscriptionWhereInput;

/**
 * Passes asked for in the app that start the day after another one ends renew it, like the renewals
 * staff make: the till's lists, its "Renew" button and the renewal rate all read this link. Call it
 * once they are paid; until then staff can still renew at the till.
 */
export async function linkAppRenewals(tx: Prisma.TransactionClient, activatedIds: string[]): Promise<void> {
  if (activatedIds.length === 0) return;
  const bought = await tx.subscription.findMany({
    where: { id: { in: activatedIds }, note: ESPACE_ENTER_NOTE, renewedFromId: null, ...NOT_A_DAY_PASS },
    select: { id: true, clientId: true, startDate: true },
  });
  for (const pass of bought) {
    const previous = await tx.subscription.findFirst({
      where: {
        id: { not: pass.id },
        clientId: pass.clientId,
        status: 'ACTIVE',
        deletedAt: null,
        endDate: addDays(pass.startDate, -1),
        renewal: null,
        ...NOT_A_DAY_PASS,
      },
      select: { id: true },
    });
    if (previous) await tx.subscription.update({ where: { id: pass.id }, data: { renewedFromId: previous.id } });
  }
}
