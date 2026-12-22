import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { invoiceDebtLabel, orderDebtLabel, passDebtLabel } from './pos.utils';
import { lockDocuments } from './row-locks';

/**
 * The till can put a whole order on the client's account: it then counts as paid, with no sale to
 * refund. These find those debts, so cancelling the order can take them off.
 */
export interface OrderOnAccount {
  clientId: string;
  number: number;
  invoices?: { type: string; year: number; sequence: number }[];
}

export function accountDebtsWhere(order: OrderOnAccount): Prisma.CreditWhereInput {
  return {
    clientId: order.clientId,
    description: {
      in: [orderDebtLabel(order.number), ...(order.invoices ?? []).map((invoice) => invoiceDebtLabel(invoice as never))],
    },
    deletedAt: null,
    // The rest of a deposit paid at the till is undone by the till's refund.
    accountCharges: { none: {} },
  };
}

/** The same, for a pass: its debts also carry the product's name after the number. */
export function passDebtsWhere(pass: OrderOnAccount): Prisma.CreditWhereInput {
  return {
    clientId: pass.clientId,
    OR: [
      { description: { startsWith: passDebtLabel(pass.number, '') } },
      { description: { in: (pass.invoices ?? []).map((invoice) => invoiceDebtLabel(invoice as never)) } },
    ],
    deletedAt: null,
    accountCharges: { none: {} },
  };
}

export interface RemovedDebt {
  id: string;
  amount: number;
}

/** Takes the debts off the account, unless some of it was repaid (`what` names it in that message). */
export async function takeOffAccount(
  tx: Prisma.TransactionClient,
  order: OrderOnAccount,
  what: string,
  where: Prisma.CreditWhereInput = accountDebtsWhere(order),
): Promise<RemovedDebt[]> {
  const found = await tx.credit.findMany({ where, select: { id: true } });
  if (found.length === 0) return [];
  // Read again once locked: a repayment may have been under way.
  await lockDocuments(tx, { creditIds: found.map((row) => row.id) });
  const credits = await tx.credit.findMany({
    where,
    select: { id: true, amount: true, payments: { where: { deletedAt: null }, select: { id: true } } },
  });
  if (credits.some((row) => row.payments.length > 0)) {
    throw new BadRequestException(`Part of this ${what} was repaid on the client account: undo that repayment first`);
  }
  await tx.credit.updateMany({ where: { id: { in: credits.map((row) => row.id) } }, data: { deletedAt: new Date() } });
  return credits.map((row) => ({ id: row.id, amount: Number(row.amount) }));
}
