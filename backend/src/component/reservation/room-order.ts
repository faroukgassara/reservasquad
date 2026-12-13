import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { sumMoney } from 'src/common/utils/money';
import { takeOffAccount } from '../pos/account-debts';
import { EPSILON, ESPACE_ROOM_NOTE, round3 } from '../pos/pos.utils';
import { lockDocuments } from '../pos/row-locks';

/**
 * A room booked from the student space has an order the till collects. These keep the two in step;
 * each takes the transaction that is changing one of them.
 */
type Tx = Prisma.TransactionClient;

const dayFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', day: 'numeric', month: 'short' });
const hourFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' });

/** "Salle 1, 18 déc., 14:00 à 16:00": the order's line, also used in notifications. */
export function roomOrderLine(roomName: string, startAt: Date, endAt: Date): string {
  return `${roomName}, ${dayFormat.format(startAt)}, ${hourFormat.format(startAt)} à ${hourFormat.format(endAt)}`;
}

/** The order the till collects for a booking. */
export function createRoomOrder(
  tx: Tx,
  order: { clientId: string; salespersonId?: string | null; name: string; price: number },
): Promise<{ id: string; number: number }> {
  const { clientId, salespersonId, name, price } = order;
  return tx.saleOrder.create({
    data: {
      clientId,
      salespersonId: salespersonId || null,
      note: ESPACE_ROOM_NOTE,
      untaxed: price,
      taxTotal: 0,
      total: price,
      amountPaid: 0,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      lines: {
        create: [
          {
            productName: name,
            quantity: 1,
            unitPrice: price,
            discountPct: 0,
            taxRate: 0,
            subtotal: price,
            taxAmount: 0,
            total: price,
            sortOrder: 0,
          },
        ],
      },
    },
    select: { id: true, number: true },
  });
}

/** Locks the order first, so a payment at the till and a change of the booking wait for each other. */
async function lockedOrder(tx: Tx, saleOrderId: string) {
  await lockDocuments(tx, { saleOrderIds: [saleOrderId] });
  const order = await tx.saleOrder.findUnique({
    where: { id: saleOrderId },
    select: {
      id: true,
      number: true,
      clientId: true,
      status: true,
      total: true,
      amountPaid: true,
      invoices: {
        where: { type: 'INVOICE' },
        select: { type: true, status: true, year: true, sequence: true, deletedAt: true },
      },
    },
  });
  return order && { ...order, live: order.invoices.filter((row) => row.status !== 'CANCELLED' && !row.deletedAt) };
}

type LockedOrder = NonNullable<Awaited<ReturnType<typeof lockedOrder>>>;

/** After a payment or refund: the bookings behind these sale lines are paid, or not any more. */
export async function syncRoomPayment(
  tx: Tx,
  lines: ReadonlyArray<{ saleOrderId?: string | null; invoiceId?: string | null }>,
): Promise<void> {
  const invoiceIds = lines.flatMap((line) => line.invoiceId ?? []);
  const invoices = invoiceIds.length
    ? await tx.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { saleOrderId: true } })
    : [];
  const saleOrderIds = [...new Set([...lines, ...invoices].flatMap((line) => line.saleOrderId ?? []))];
  if (saleOrderIds.length === 0) return;

  const bookings = await tx.reservation.findMany({
    where: { saleOrderId: { in: saleOrderIds } },
    select: {
      id: true,
      isPaid: true,
      status: true,
      deletedAt: true,
      saleOrder: {
        select: {
          id: true,
          status: true,
          total: true,
          amountPaid: true,
          invoices: { where: { status: 'POSTED' }, select: { id: true } },
        },
      },
    },
  });
  for (const booking of bookings) {
    const order = booking.saleOrder!;
    const isPaid = Number(order.amountPaid) + EPSILON >= Number(order.total);
    if (isPaid !== booking.isPaid) {
      await tx.reservation.update({ where: { id: booking.id }, data: { isPaid, paidAt: isPaid ? new Date() : null } });
    }
    // The booking was cancelled while paid: once the money is given back, nothing is left to collect.
    const gone = booking.status === 'CANCELLED' || booking.deletedAt !== null;
    if (gone && order.status === 'CONFIRMED' && Number(order.amountPaid) <= EPSILON && order.invoices.length === 0) {
      await tx.saleOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });
    }
  }
}

export interface CancelledOrder {
  /** The till collected the money and still has to give it back. */
  refundDue: boolean;
  /** Debts taken off the client's account. */
  credits: { id: string; amount: number }[];
}

/** The booking is cancelled: so is its order, unless the till collected it (it refunds it first). */
export async function cancelRoomOrder(tx: Tx, saleOrderId: string): Promise<CancelledOrder> {
  const order = await lockedOrder(tx, saleOrderId);
  if (!order || order.status !== 'CONFIRMED') return { refundDue: false, credits: [] };
  if (order.live.some((invoice) => invoice.status === 'POSTED')) {
    throw new BadRequestException('This order has a posted invoice');
  }
  const credits = await takeOffAccount(tx, order, 'booking');
  const collected = sumMoney([order.amountPaid, ...credits.map((credit) => -credit.amount)]);
  if (collected > EPSILON && collected + EPSILON >= Number(order.total)) return { refundDue: true, credits };
  if (collected > EPSILON) {
    throw new BadRequestException('Refund the deposit of this booking at the till before cancelling it');
  }
  const settled = credits.length > 0;
  await tx.saleOrder.update({ where: { id: saleOrderId }, data: { status: 'CANCELLED', ...(settled && { amountPaid: 0 }) } });
  if (settled) await tx.reservation.updateMany({ where: { saleOrderId }, data: { isPaid: false, paidAt: null } });
  await tx.invoice.updateMany({ where: { saleOrderId, status: 'DRAFT' }, data: { status: 'CANCELLED' } });
  return { refundDue: false, credits };
}

/** The booking changed, and its order follows. The price only moves while nothing is paid or invoiced. */
export async function updateRoomOrder(
  tx: Tx,
  saleOrderId: string,
  name: string,
  wanted: number,
): Promise<{ price: number; isPaid: boolean }> {
  const order = await lockedOrder(tx, saleOrderId);
  // Cancelled by the student or at the till while staff had the booking open.
  if (!order || order.status === 'CANCELLED') {
    throw new ConflictException('This booking changed meanwhile: reload it');
  }
  const paid = Number(order.amountPaid);
  const price = paid > EPSILON ? Number(order.total) : round3(wanted);
  const repriced = Math.abs(price - Number(order.total)) > EPSILON;
  if (repriced && order.live.length > 0) {
    throw new BadRequestException('Cancel the invoice of this booking before changing its price');
  }
  if (repriced) await tx.saleOrder.update({ where: { id: saleOrderId }, data: { untaxed: price, total: price } });
  await tx.saleOrderLine.updateMany({
    where: { saleOrderId },
    data: { productName: name, ...(repriced && { unitPrice: price, subtotal: price, total: price }) },
  });
  return { price, isPaid: paid + EPSILON >= price };
}
