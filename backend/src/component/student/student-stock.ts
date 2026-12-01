import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';

/** Limits on what a student can order from the espace (staff orders at the till are not limited). */
export const STUDENT_MAX_QTY_PER_LINE = 20;
export const STUDENT_MAX_LINES_PER_ORDER = 20;
export const STUDENT_MAX_REDEEM_QTY = 10;
/** Unpaid snack-bar orders a student may have waiting at once. */
export const STUDENT_MAX_PENDING_BUVETTE_ORDERS = 2;

/**
 * Takes `quantity` out of stock for a product inside the caller's transaction.
 * Stock-tracked products are only decremented when enough is left — one conditional statement,
 * so two orders at the same moment can't both take the last unit and push stock negative.
 * Other product types keep the previous behaviour (plain decrement).
 */
export async function takeStock(
  tx: Prisma.TransactionClient,
  product: { id: string; name: string; type: string },
  quantity: number,
): Promise<void> {
  if (product.type !== 'STOCKABLE') {
    await tx.posProduct.update({
      where: { id: product.id },
      data: { stockQty: { decrement: quantity } },
    });
    return;
  }
  const updated = await tx.posProduct.updateMany({
    where: { id: product.id, stockQty: { gte: quantity } },
    data: { stockQty: { decrement: quantity } },
  });
  if (updated.count !== 1) {
    throw new BadRequestException(`Insufficient stock for ${product.name}`);
  }
}
