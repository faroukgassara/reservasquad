/** The documents staff receive when a student wins a reward that costs no money. */
import {
  ESaleOrderStatus,
  ESubscriptionStatus,
  ESubscriptionUnit,
  Prisma,
} from 'src/generated/prisma/client';
import { buildDocumentLines, periodEnd, round3, toDateOnly } from 'src/component/pos/pos.utils';
import { allocateSubscriptionNumber } from 'src/component/pos/subscription-number';
import { takeStock } from './student-stock';
import { tunisDayKey } from './tunis-time';

interface RewardOwner {
  clientId: string;
  userId: string;
  note: string;
}

/** A draft pass, marked paid, for staff to apply. */
export async function createRewardPass(
  tx: Prisma.TransactionClient,
  { clientId, userId, note }: RewardOwner,
  product: {
    id: string;
    name: string;
    price: Prisma.Decimal | number;
    subscriptionDuration: number | null;
    subscriptionUnit: string | null;
  },
) {
  const startDate = toDateOnly(tunisDayKey());
  const duration = product.subscriptionDuration ?? 1;
  const unit = (product.subscriptionUnit ?? ESubscriptionUnit.DAY) as ESubscriptionUnit;
  const total = round3(Number(product.price));
  const number = await allocateSubscriptionNumber(tx, duration, unit);

  return tx.subscription.create({
    data: {
      ...(number !== undefined && { number }),
      status: ESubscriptionStatus.DRAFT,
      clientId,
      productId: product.id,
      productName: product.name,
      duration,
      unit,
      startDate,
      endDate: periodEnd(startDate, duration, unit),
      unitPrice: Number(product.price),
      discountType: 'PERCENT',
      discountPct: 0,
      discountAmount: 0,
      taxRate: 0,
      subtotal: total,
      taxAmount: 0,
      total,
      amountPaid: total,
      note,
      createdById: userId,
      activatedAt: null,
    },
  });
}

/** A confirmed one-item order, marked paid, waiting to be handed over. Takes the stock. */
export async function createRewardOrder(
  tx: Prisma.TransactionClient,
  { clientId, userId, note }: RewardOwner,
  product: {
    id: string;
    name: string;
    price: Prisma.Decimal | number;
    taxRate: Prisma.Decimal | number;
    type: string;
  },
) {
  const { lines, untaxed, taxTotal, total } = buildDocumentLines([
    {
      productId: product.id,
      productName: product.name,
      quantity: 1,
      unitPrice: Number(product.price),
      discountPct: 0,
      taxRate: Number(product.taxRate),
    },
  ]);

  const order = await tx.saleOrder.create({
    data: {
      status: ESaleOrderStatus.CONFIRMED,
      clientId,
      salespersonId: userId,
      note,
      untaxed,
      taxTotal,
      total,
      amountPaid: total,
      confirmedAt: new Date(),
      lines: { create: lines },
    },
    select: { id: true, number: true, status: true, total: true },
  });

  for (const line of lines) {
    if (!line.productId) continue;
    await takeStock(tx, product, Number(line.quantity));
  }

  return order;
}
