import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from 'src/generated/prisma/client';
import { CreatePosOrderDto } from 'src/dto/pos/posOrder.dto';

/**
 * Idempotency for the till. Each cart carries a number chosen by the till; it is stored in the
 * same transaction as the sale. A second request with that number gets the first sale back.
 */
export interface SaleRequest {
  key: string;
  fingerprint: string;
}

/** What is stored for a finished request: a till order, or a sale put on the client account. */
export type SaleResult =
  | { orderId: string; orderNumber: number }
  | { onCredit: true; clientId: string; count: number; total: number };

export function saleRequestOf(dto: CreatePosOrderDto): SaleRequest | null {
  if (!dto.requestId) return null;
  // Everything that decides what is sold and how it is paid (not the note).
  const content = JSON.stringify([
    dto.creditClientId ?? null,
    dto.lines.map((line) => [
      line.productId ?? null,
      line.saleOrderId ?? null,
      line.saleOrderLineId ?? null,
      line.subscriptionId ?? null,
      line.creditId ?? null,
      line.invoiceId ?? null,
      Boolean(line.creditRemainder),
      line.quantity,
      line.unitPrice,
      line.discountPct ?? 0,
    ]),
    dto.payments.map((payment) => [payment.method, payment.amount]),
  ]);
  return { key: dto.requestId, fingerprint: createHash('sha256').update(content).digest('hex') };
}

/**
 * First write of the sale's transaction. A concurrent copy of the same request waits here until
 * the first commits, then fails on the key (see isRepeatedRequest) without selling anything.
 */
export async function claimSaleRequest(tx: Prisma.TransactionClient, request: SaleRequest | null): Promise<void> {
  if (request) await tx.posRequest.create({ data: request });
}

export async function recordSaleResult(
  tx: Prisma.TransactionClient,
  request: SaleRequest | null,
  result: SaleResult,
): Promise<void> {
  if (request) await tx.posRequest.update({ where: { key: request.key }, data: { result } });
}

export function isRepeatedRequest(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** The result of an earlier, successful request with this number; null if there is none. */
export async function earlierSale(
  db: Prisma.TransactionClient,
  request: SaleRequest,
): Promise<SaleResult | null> {
  const row = await db.posRequest.findUnique({ where: { key: request.key } });
  if (!row?.result) return null;
  const result = row.result as unknown as SaleResult;
  if (row.fingerprint !== request.fingerprint) {
    // The cart changed after a sale that did go through: never drop the change silently.
    throw new ConflictException({
      code: 'SALE_ALREADY_RECORDED',
      orderNumber: 'orderNumber' in result ? result.orderNumber : null,
      message: 'This sale was already recorded. Check it before validating the new cart.',
    });
  }
  return result;
}
