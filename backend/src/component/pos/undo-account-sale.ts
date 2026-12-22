import { BadRequestException } from '@nestjs/common';
import { sumMoney } from 'src/common/utils/money';
import { Prisma } from 'src/generated/prisma/client';
import { syncRoomPayment } from '../reservation/room-order';
import { closeUnpaidPasses } from './pass-status';
import {
  formatSaleNumber,
  formatSubscriptionNumber,
  invoiceDebtLabel,
  orderDebtLabel,
  parseSubscriptionNumberSearch,
} from './pos.utils';
import { reverseAccountPayments } from './refund-reversal';
import { lockDocuments } from './row-locks';

/**
 * A pass, order or invoice put whole on the client account counts as paid. Its debt only names it
 * in its description, so deleting the debt by hand must find it and make it unpaid again.
 */
type Tx = Prisma.TransactionClient;

interface SettledDocument {
  subscriptionId?: string | null;
  saleOrderId?: string | null;
  invoiceId?: string | null;
}

const numberIn = (description: string, pattern: RegExp) => {
  const found = pattern.exec(description)?.[1];
  return found ? parseSubscriptionNumberSearch(found) : undefined;
};

async function findDocument(tx: Tx, clientId: string, description: string | null): Promise<SettledDocument | null> {
  if (!description) return null;
  const passNumber = numberIn(description, /^Abonnement ([SP]\d+) - /);
  if (passNumber !== undefined) {
    const pass = await tx.subscription.findFirst({ where: { clientId, number: passNumber }, select: { id: true } });
    return pass && { subscriptionId: pass.id };
  }
  const orderNumber = numberIn(description, /^Commande S(\d+)$/);
  if (orderNumber !== undefined) {
    const order = await tx.saleOrder.findFirst({ where: { clientId, number: orderNumber }, select: { id: true, number: true } });
    return order && orderDebtLabel(order.number) === description ? { saleOrderId: order.id } : null;
  }
  const invoiceNumber = /^Facture FAC\/(\d{4})\/(\d{1,9})$/.exec(description);
  if (invoiceNumber) {
    const invoice = await tx.invoice.findFirst({
      where: { clientId, type: 'INVOICE', year: Number(invoiceNumber[1]), sequence: Number(invoiceNumber[2]), deletedAt: null },
      select: { id: true, type: true, year: true, sequence: true, saleOrderId: true, subscriptionId: true },
    });
    if (!invoice || invoiceDebtLabel(invoice) !== description) return null;
    return { invoiceId: invoice.id, saleOrderId: invoice.saleOrderId, subscriptionId: invoice.subscriptionId };
  }
  return null;
}

export interface UndoneSale {
  /** The document that is unpaid again, as staff know it. */
  document: string;
}

/**
 * Call before removing the debt, in the same transaction: locks it with its document. Refused if some
 * of it was repaid, or if the till collected the other part (its refund undoes both).
 */
export async function undoAccountSale(tx: Tx, creditId: string): Promise<UndoneSale | null> {
  const debt = await tx.credit.findFirst({
    where: { id: creditId, deletedAt: null },
    select: { clientId: true, description: true, accountCharges: { select: { line: true } } },
  });
  if (!debt) return null;
  if (debt.accountCharges.some(({ line }) => line.subscriptionId || line.saleOrderId || line.invoiceId)) {
    throw new BadRequestException('This debt is the rest of a till sale: refund that sale instead');
  }
  const found = await findDocument(tx, debt.clientId, debt.description);
  if (!found) return null;

  await lockDocuments(tx, {
    invoiceIds: [found.invoiceId],
    saleOrderIds: [found.saleOrderId],
    subscriptionIds: [found.subscriptionId],
    creditIds: [creditId],
  });
  // Read again once locked: a repayment or another deletion may have been under way.
  const credit = await tx.credit.findFirst({
    where: { id: creditId, deletedAt: null },
    select: { amount: true, payments: { where: { deletedAt: null }, select: { id: true } } },
  });
  if (!credit) return null;
  if (credit.payments.length > 0) {
    throw new BadRequestException('Part of this debt was repaid: undo that repayment first');
  }

  const amount = Number(credit.amount);
  const left = (paid: Prisma.Decimal) => Math.max(0, sumMoney([paid, -amount]));
  let document = debt.description!;
  let documentNumber: string | null = null;

  if (found.subscriptionId) {
    const pass = await tx.subscription.findUniqueOrThrow({ where: { id: found.subscriptionId } });
    await tx.subscription.update({ where: { id: pass.id }, data: { amountPaid: left(pass.amountPaid) } });
    await closeUnpaidPasses(tx, [pass.id]);
    documentNumber = formatSubscriptionNumber(pass.number);
    document = `Abonnement ${documentNumber}`;
  }
  if (found.saleOrderId) {
    const order = await tx.saleOrder.findUniqueOrThrow({ where: { id: found.saleOrderId } });
    await tx.saleOrder.update({ where: { id: order.id }, data: { amountPaid: left(order.amountPaid) } });
    documentNumber = formatSaleNumber(order.number);
    document = orderDebtLabel(order.number);
  }
  await reverseAccountPayments(tx, found, documentNumber, amount);
  if (found.saleOrderId) await syncRoomPayment(tx, [{ saleOrderId: found.saleOrderId }]);
  return { document };
}
