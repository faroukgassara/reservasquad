import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';

/**
 * Selling entirely on the client account. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
// A real database, cold on the first run.
jest.setTimeout(30000);

suite('a sale entirely on the client account', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let clientId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    orders = new PosOrderService(prisma, { log: async () => undefined } as never, new StudentPointsService(prisma), {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","Subscription","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } })).id;
  });

  const onAccount = (lines: { quantity?: number; unitPrice: number }[]) =>
    orders.create({
      creditClientId: clientId,
      lines: lines.map((line) => ({ quantity: 1, ...line })),
      payments: [{ method: 'CLIENT_ACCOUNT', amount: lines.reduce((sum, l) => sum + l.unitPrice, 0) }],
    } as never);

  const debts = async () =>
    (await prisma.credit.findMany({ where: { clientId } })).reduce((sum, c) => sum + Number(c.amount), 0);
  const saleOrder = (total: number) => prisma.saleOrder.create({ data: { clientId, status: 'CONFIRMED', total } });
  const subscription = (total: number, status: 'DRAFT' | 'ACTIVE' | 'CANCELLED' = 'DRAFT') =>
    prisma.subscription.create({
      data: {
        clientId, productName: 'Mensuel', duration: 1, unit: 'MONTH', startDate: new Date(), endDate: new Date(),
        unitPrice: total, subtotal: total, taxAmount: 0, total, status,
      },
    });
  const invoiceFor = (total: number, origin: { saleOrderId?: string; subscriptionId?: string }) =>
    prisma.invoice.create({
      data: { clientId, type: 'INVOICE', status: 'POSTED', invoiceDate: new Date(), total, year: 2026, sequence: 1, ...origin },
    });

  it('the same sale order twice cannot be charged twice', async () => {
    const doc = await saleOrder(50);
    const line = { saleOrderId: doc.id, unitPrice: 50 };

    await expect(onAccount([line, line])).rejects.toThrow('exceeds');
    expect(await debts()).toBe(0);
  });

  it('a sale order can still be put on the account in two parts', async () => {
    const doc = await saleOrder(50);

    await onAccount([
      { saleOrderId: doc.id, unitPrice: 20 },
      { saleOrderId: doc.id, unitPrice: 30 },
    ] as never);

    expect(await debts()).toBe(50);
  });

  it('the same subscription twice cannot be charged twice', async () => {
    const sub = await subscription(80);
    const line = { subscriptionId: sub.id, unitPrice: 80 };

    await expect(onAccount([line, line])).rejects.toThrow('exceeds');
    expect(await debts()).toBe(0);
  });

  it('the same invoice twice cannot be charged twice', async () => {
    const invoice = await invoiceFor(40, {});
    const line = { invoiceId: invoice.id, unitPrice: 40 };

    await expect(onAccount([line, line])).rejects.toThrow();
    expect(await debts()).toBe(0);
  });

  it('an invoice and its own sale order cannot both be charged', async () => {
    const doc = await saleOrder(50);
    const invoice = await invoiceFor(50, { saleOrderId: doc.id });

    await expect(
      onAccount([
        { saleOrderId: doc.id, unitPrice: 50 },
        { invoiceId: invoice.id, unitPrice: 50 },
      ] as never),
    ).rejects.toThrow();
    expect(await debts()).toBe(0);
  });

  it('one line cannot settle two documents', async () => {
    const doc = await saleOrder(50);
    const sub = await subscription(50);

    await expect(onAccount([{ saleOrderId: doc.id, subscriptionId: sub.id, unitPrice: 50 } as never])).rejects.toThrow();
    expect(await debts()).toBe(0);
  });

  it('does not bring a cancelled subscription back to life', async () => {
    const sub = await subscription(80, 'CANCELLED');
    const invoice = await invoiceFor(80, { subscriptionId: sub.id });

    await onAccount([{ invoiceId: invoice.id, unitPrice: 80 } as never]);

    expect((await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('CANCELLED');
  });

  it('accepts a balance with millimes exactly', async () => {
    const doc = await saleOrder(30.625);

    await onAccount([{ saleOrderId: doc.id, unitPrice: 30.625 } as never]);

    expect(await debts()).toBe(30.625);
    expect(Number((await prisma.saleOrder.findUniqueOrThrow({ where: { id: doc.id } })).amountPaid)).toBe(30.625);
  });
});
