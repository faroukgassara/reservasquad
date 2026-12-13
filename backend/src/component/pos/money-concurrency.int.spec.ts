import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreditService } from '../credit/credit.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';
import { PosSaleOrderService } from './pos-sale-order.service';

/**
 * Real services against a real PostgreSQL, firing the same request twice at once.
 * It empties tables, so it only runs against a database made for it:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest money-concurrency
 *
 * Apply the migrations to that database first. Without the variable the suite is skipped.
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;

suite('money paths under concurrent requests', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let saleOrders: PosSaleOrderService;
  let credits: CreditService;

  const audit = { log: async () => undefined } as never;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const points = new StudentPointsService(prisma);
    const presence = { recordFromActivatedSubscription: async () => undefined } as never;
    orders = new PosOrderService(prisma, audit, points, presence);
    saleOrders = new PosSaleOrderService(prisma, audit, points, {} as never);
    credits = new CreditService(prisma, audit, { get: () => ({}) } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
  });

  /** Fires both at once and reports how many went through. */
  async function twice(action: () => Promise<unknown>) {
    const results = await Promise.allSettled([action(), action()]);
    return results.filter((r) => r.status === 'fulfilled').length;
  }

  const product = (stockQty: number) =>
    prisma.posProduct.create({ data: { name: `Café ${Math.random()}`, price: 50, stockQty, type: 'STOCKABLE' } });
  const client = () => prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } });
  const stockOf = async (id: string) => Number((await prisma.posProduct.findUniqueOrThrow({ where: { id } })).stockQty);

  async function saleOrder(status: 'DRAFT' | 'CONFIRMED', clientId: string, productId?: string) {
    return prisma.saleOrder.create({
      data: {
        clientId,
        status,
        total: 50,
        ...(productId && {
          lines: {
            create: [
              { productId, productName: 'Café', quantity: 2, unitPrice: 25, subtotal: 50, taxAmount: 0, total: 50 },
            ],
          },
        }),
      },
    });
  }

  const paidFor = async (id: string) => Number((await prisma.saleOrder.findUniqueOrThrow({ where: { id } })).amountPaid);

  it('a sale is refunded once', async () => {
    const item = await product(10);
    const sale = (await orders.create({
      lines: [{ productId: item.id, quantity: 1, unitPrice: 50 }],
      payments: [{ method: 'CASH', amount: 50 }],
    } as never)) as { lines: { id: string }[]; id: string };

    const ok = await twice(() =>
      orders.refund(sale.id, { lines: [{ lineId: sale.lines[0].id, quantity: 1 }], method: 'CASH' } as never),
    );

    expect(ok).toBe(1);
    expect(await prisma.posOrder.count({ where: { status: 'REFUND' } })).toBe(1);
    expect(await stockOf(item.id)).toBe(10);
  });

  it('a sale order is paid once at the till', async () => {
    const who = await client();
    const doc = await saleOrder('CONFIRMED', who.id);

    const ok = await twice(() =>
      orders.create({
        lines: [{ saleOrderId: doc.id, quantity: 1, unitPrice: 50 }],
        payments: [{ method: 'CASH', amount: 50 }],
      } as never),
    );

    expect(ok).toBe(1);
    expect(await paidFor(doc.id)).toBe(50);
  });

  it('a sale order put on the client account is charged once', async () => {
    const who = await client();
    const doc = await saleOrder('CONFIRMED', who.id);

    const ok = await twice(() =>
      orders.create({
        creditClientId: who.id,
        lines: [{ saleOrderId: doc.id, quantity: 1, unitPrice: 50 }],
        payments: [{ method: 'CLIENT_ACCOUNT', amount: 50 }],
      } as never),
    );

    expect(ok).toBe(1);
    expect(await prisma.credit.count()).toBe(1);
    expect(await paidFor(doc.id)).toBe(50);
  });

  it('paying a sale order and its invoice at the same time takes the money once', async () => {
    const who = await client();
    const doc = await saleOrder('CONFIRMED', who.id);
    const invoice = await prisma.invoice.create({
      data: { clientId: who.id, saleOrderId: doc.id, status: 'POSTED', type: 'INVOICE', total: 50, invoiceDate: new Date() },
    });
    const pay = (line: Record<string, unknown>) =>
      orders.create({
        lines: [{ ...line, quantity: 1, unitPrice: 50 }],
        payments: [{ method: 'CASH', amount: 50 }],
      } as never);

    const results = await Promise.allSettled([pay({ saleOrderId: doc.id }), pay({ invoiceId: invoice.id })]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await paidFor(doc.id)).toBe(50);
  });

  it('a client debt is not settled beyond its amount', async () => {
    const who = await client();
    const debt = await prisma.credit.create({ data: { clientId: who.id, date: new Date(), amount: 30 } });

    const ok = await twice(() => credits.addPayment(debt.id, { amount: 30, date: '2026-12-07' } as never));

    expect(ok).toBe(1);
    expect(await prisma.creditPayment.count()).toBe(1);
  });

  it('deleting a debt twice returns the goods to stock once', async () => {
    const who = await client();
    const item = await product(5);
    const debt = await prisma.credit.create({
      data: { clientId: who.id, date: new Date(), amount: 100, productId: item.id, quantity: 2 },
    });

    const ok = await twice(() => credits.deleteCredit(debt.id));

    expect(ok).toBe(1);
    expect(await stockOf(item.id)).toBe(7);
  });

  it('confirming a quotation twice takes the stock once', async () => {
    const who = await client();
    const item = await product(10);
    const doc = await saleOrder('DRAFT', who.id, item.id);

    const ok = await twice(() => saleOrders.confirm(doc.id));

    expect(ok).toBe(1);
    expect(await stockOf(item.id)).toBe(8);
  });

  it('cancelling an order twice returns the stock once', async () => {
    const who = await client();
    const item = await product(8);
    const doc = await saleOrder('CONFIRMED', who.id, item.id);

    const ok = await twice(() => saleOrders.cancel(doc.id));

    expect(ok).toBe(1);
    expect(await stockOf(item.id)).toBe(10);
  });
});
