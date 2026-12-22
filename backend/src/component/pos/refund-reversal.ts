import { BadRequestException } from '@nestjs/common';
import { roundMoney, sumMoney } from 'src/common/utils/money';
import { Prisma } from 'src/generated/prisma/client';
import { EPSILON, formatOrderNumber, formatSaleNumber, formatSubscriptionNumber, sumBy } from './pos.utils';

/** Undoing what a till sale wrote besides its own ticket: invoice payments and client debt. */

/**
 * The share of a line's amount that belongs to the units refunded now. Worked out from the
 * running total, so several partial refunds add up to exactly the amount.
 */
export function refundPortion(amount: number, quantity: number, before: number, now: number): number {
  if (!quantity) return 0;
  const upTo = (units: number) =>
    Math.abs(units - quantity) <= EPSILON ? amount : roundMoney((amount * units) / quantity);
  return sumMoney([upTo(before + now), -upTo(before)]);
}

/** Takes refunded amounts back off the client's debts. Refused if that part was already paid. */
export async function reduceDebts(tx: Prisma.TransactionClient, byCredit: Map<string, number>) {
  for (const [creditId, refunded] of byCredit) {
    if (refunded <= 0) continue;
    const debt = await tx.credit.findFirst({
      where: { id: creditId, deletedAt: null },
      include: { payments: { where: { deletedAt: null }, select: { amount: true } } },
    });
    if (!debt) continue; // already removed by hand: nothing is owed any more
    const paid = sumBy(debt.payments, (p) => p.amount);
    const unpaid = sumMoney([debt.amount, -paid]);
    if (refunded > unpaid + EPSILON && paid > 0) {
      throw new BadRequestException(
        'Part of what this sale left on the client account has already been paid: refund or delete that payment first',
      );
    }
    const left = sumMoney([debt.amount, -Math.min(refunded, unpaid)]);
    await tx.credit.update({
      where: { id: creditId },
      data: left <= EPSILON ? { deletedAt: new Date() } : { amount: left.toFixed(3) },
    });
  }
}

type Payment = { id: string; amount: Prisma.Decimal };

/** Removes up to `amount` from these invoice payments and returns what was actually removed. */
async function takeBack(tx: Prisma.TransactionClient, payments: Payment[], amount: number) {
  let left = amount;
  for (const payment of payments) {
    if (left <= EPSILON) break;
    const held = roundMoney(payment.amount);
    if (left + EPSILON >= held) {
      await tx.invoicePayment.delete({ where: { id: payment.id } });
      left = sumMoney([left, -held]);
    } else {
      await tx.invoicePayment.update({ where: { id: payment.id }, data: { amount: sumMoney([held, -left]) } });
      left = 0;
    }
  }
  return sumMoney([amount, -Math.max(0, left)]);
}

/** The invoice payments the refunded line created: the money part and the on-account part. */
export async function reverseLinePayments(
  tx: Prisma.TransactionClient,
  lineId: string,
  money: number,
  onAccount: number,
): Promise<boolean> {
  const payments = await tx.invoicePayment.findMany({
    where: { posOrderLineId: lineId },
    select: { id: true, amount: true, method: true, invoiceId: true },
  });
  if (payments.length === 0) return false;
  for (const invoiceId of new Set(payments.map((p) => p.invoiceId))) {
    const own = payments.filter((p) => p.invoiceId === invoiceId);
    const removed = sumMoney([
      await takeBack(tx, own.filter((p) => p.method !== 'CLIENT_ACCOUNT'), money),
      await takeBack(tx, own.filter((p) => p.method === 'CLIENT_ACCOUNT'), onAccount),
    ]);
    await tx.invoice.update({ where: { id: invoiceId }, data: { amountPaid: { decrement: removed } } });
  }
  return true;
}

/**
 * Till money that reached an order's or subscription's invoice without being tied to a line:
 * paid before the invoice was made (copied over then), or sold before lines were linked.
 */
export async function reverseUnlinkedPayments(
  tx: Prisma.TransactionClient,
  document: { saleOrderId?: string | null; subscriptionId?: string | null },
  orderNumber: number,
  amount: number,
) {
  const origin = document.saleOrderId
    ? { saleOrderId: document.saleOrderId }
    : { subscriptionId: document.subscriptionId! };
  const invoice = await tx.invoice.findFirst({
    where: { ...origin, type: 'INVOICE', status: { not: 'CANCELLED' }, deletedAt: null },
    select: { id: true, saleOrder: { select: { number: true } }, subscription: { select: { number: true } } },
  });
  if (!invoice) return;
  const documentNumber = invoice.saleOrder
    ? formatSaleNumber(invoice.saleOrder.number)
    : formatSubscriptionNumber(invoice.subscription!.number);
  const payments = await tx.invoicePayment.findMany({
    where: {
      invoiceId: invoice.id,
      posOrderLineId: null,
      note: { in: [`Caisse - Commande ${formatOrderNumber(orderNumber)}`, `Caisse - ${documentNumber}`] },
    },
    select: { id: true, amount: true },
  });
  const removed = await takeBack(tx, payments, amount);
  if (removed > 0) {
    await tx.invoice.update({ where: { id: invoice.id }, data: { amountPaid: { decrement: removed } } });
  }
}

/** What a debt put on the document's invoice: paid on the account, or copied when the invoice was made later. */
export async function reverseAccountPayments(
  tx: Prisma.TransactionClient,
  document: { invoiceId?: string | null; saleOrderId?: string | null; subscriptionId?: string | null },
  documentNumber: string | null,
  amount: number,
) {
  let origin: Prisma.InvoiceWhereInput = { subscriptionId: document.subscriptionId! };
  if (document.saleOrderId) origin = { saleOrderId: document.saleOrderId };
  if (document.invoiceId) origin = { id: document.invoiceId };
  const invoice = await tx.invoice.findFirst({
    where: { ...origin, type: 'INVOICE', status: { not: 'CANCELLED' }, deletedAt: null },
    select: { id: true },
  });
  if (!invoice) return;
  const payments = await tx.invoicePayment.findMany({
    where: {
      invoiceId: invoice.id,
      posOrderLineId: null,
      OR: [{ method: 'CLIENT_ACCOUNT' }, ...(documentNumber ? [{ note: `Caisse - ${documentNumber}` }] : [])],
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, amount: true },
  });
  const removed = await takeBack(tx, payments, amount);
  if (removed > 0) {
    await tx.invoice.update({ where: { id: invoice.id }, data: { amountPaid: { decrement: removed } } });
  }
}
