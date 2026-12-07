import { Prisma } from 'src/generated/prisma/client';

/**
 * Row locks for money. PostgreSQL's default isolation lets two transactions read the same
 * "remaining to pay" and both act on it. Call these first, inside the transaction, and read
 * afterwards: the second request then waits and sees what the first one saved.
 *
 * Always lock in the same order (till order, invoices, sale orders, subscriptions, credits; then
 * by id) so two requests can never wait on each other forever.
 */
type Ids = ReadonlyArray<string | null | undefined>;

export interface SettlementIds {
  invoiceIds?: Ids;
  saleOrderIds?: Ids;
  subscriptionIds?: Ids;
  creditIds?: Ids;
}

const unique = (ids: Ids = []): string[] => [...new Set(ids.filter((id): id is string => Boolean(id)))].sort();

async function lockRows(tx: Prisma.TransactionClient, table: Prisma.Sql, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT "id" FROM ${table} WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
}

/** A till order, so it cannot be refunded twice at once. */
export async function lockPosOrder(tx: Prisma.TransactionClient, id: string): Promise<void> {
  await lockRows(tx, Prisma.sql`"PosOrder"`, [id]);
}

/**
 * The documents a payment or refund reads or changes. An invoice and its sale order or
 * subscription carry the same money, so asking for one locks the other too.
 */
export async function lockDocuments(tx: Prisma.TransactionClient, ids: SettlementIds): Promise<void> {
  let invoiceIds = unique(ids.invoiceIds);
  let saleOrderIds = unique(ids.saleOrderIds);
  let subscriptionIds = unique(ids.subscriptionIds);

  if (invoiceIds.length || saleOrderIds.length || subscriptionIds.length) {
    const linked = await tx.invoice.findMany({
      where: {
        OR: [
          { id: { in: invoiceIds } },
          { saleOrderId: { in: saleOrderIds } },
          { subscriptionId: { in: subscriptionIds } },
        ],
      },
      select: { id: true, saleOrderId: true, subscriptionId: true },
    });
    invoiceIds = unique([...invoiceIds, ...linked.map((i) => i.id)]);
    saleOrderIds = unique([...saleOrderIds, ...linked.map((i) => i.saleOrderId)]);
    subscriptionIds = unique([...subscriptionIds, ...linked.map((i) => i.subscriptionId)]);
  }

  await lockRows(tx, Prisma.sql`"Invoice"`, invoiceIds);
  await lockRows(tx, Prisma.sql`"SaleOrder"`, saleOrderIds);
  await lockRows(tx, Prisma.sql`"Subscription"`, subscriptionIds);
  await lockRows(tx, Prisma.sql`"Credit"`, unique(ids.creditIds));
}
