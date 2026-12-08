import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';

/**
 * Loyalty points follow each product's "eligible for points" flag. Throwaway local database only
 * (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
// A real database, cold on the first run.
jest.setTimeout(30000);

suite('points eligibility per product', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let clientId: string;
  let coffee: string; // earns, 10 DT
  let ticket: string; // earns nothing, 30 DT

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
    // The programme has started, whatever time zone the test database runs in.
    await prisma.posSettings.updateMany({ data: { studentProgramStartedAt: new Date(0) } });
    await prisma.posSession.create({ data: { openingCash: 0 } });
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } })).id;
    coffee = (await prisma.posProduct.create({ data: { name: 'Coffee', price: 10 } })).id;
    ticket = (await prisma.posProduct.create({ data: { name: 'Ticket', price: 30, eligibleForPoints: false } })).id;
  });

  const points = async () =>
    Number((await prisma.creditClient.findUniqueOrThrow({ where: { id: clientId } })).pointsBalance);

  const sell = (lines: object[], payments: { method: string; amount: number }[]) =>
    orders.create({ creditClientId: clientId, lines, payments } as never) as Promise<any>;
  const cash = (amount: number) => [{ method: 'CASH', amount }];
  const product = (productId: string, unitPrice: number, quantity = 1) => ({ productId, unitPrice, quantity });
  const refund = (order: any, productId: string) =>
    orders.refund(order.id, {
      method: 'CASH',
      lines: [{ lineId: order.lines.find((l: any) => l.productId === productId).id, quantity: 1 }],
    } as never);

  const saleOrder = () =>
    prisma.saleOrder.create({
      data: {
        clientId,
        status: 'CONFIRMED',
        total: 40,
        lines: {
          create: [
            { productId: coffee, productName: 'Coffee', quantity: 1, unitPrice: 10, subtotal: 10, taxAmount: 0, total: 10 },
            { productId: ticket, productName: 'Ticket', quantity: 1, unitPrice: 30, subtotal: 30, taxAmount: 0, total: 30 },
          ],
        },
      },
      include: { lines: true },
    });

  const payBack = async () => {
    for (const credit of await prisma.credit.findMany({ where: { clientId } })) {
      await sell([{ creditId: credit.id, unitPrice: Number(credit.amount), quantity: 1 }], cash(Number(credit.amount)));
    }
  };

  it('a mixed ticket earns on the eligible products only, at the full price', async () => {
    const order = await sell([product(coffee, 10), product(ticket, 30)], cash(40));

    expect(Number(order.total)).toBe(40);
    expect(await points()).toBe(10);
  });

  it('an ineligible product alone earns nothing', async () => {
    await sell([product(ticket, 30)], cash(30));

    expect(await points()).toBe(0);
    expect(await prisma.studentPointLedger.count()).toBe(0);
  });

  it('refunding the ineligible item takes no points back; the eligible one takes its own', async () => {
    const order = await sell([product(coffee, 10), product(ticket, 30)], cash(40));

    await refund(order, ticket);
    expect(await points()).toBe(10);

    await refund(order, coffee);
    expect(await points()).toBe(0);
  });

  it('a refund follows the rule as it was when sold', async () => {
    const order = await sell([product(coffee, 10)], cash(10));
    await prisma.posProduct.update({ where: { id: coffee }, data: { eligibleForPoints: false } });

    await refund(order, coffee);

    expect(await points()).toBe(0);
  });

  it('a part paid on the account earns only its eligible share, now and when paid back', async () => {
    await sell(
      [product(coffee, 10), product(ticket, 30)],
      [{ method: 'CASH', amount: 20 }, { method: 'CLIENT_ACCOUNT', amount: 20 }],
    );
    expect(await points()).toBe(5);

    await payBack();
    expect(await points()).toBe(10);
  });

  it('a product bought entirely on the account earns nothing when paid back if ineligible', async () => {
    await sell([product(ticket, 30)], [{ method: 'CLIENT_ACCOUNT', amount: 30 }]);

    await payBack();

    expect(await points()).toBe(0);
  });

  it('a whole sale order earns on its eligible items, cash or on account', async () => {
    const doc = await saleOrder();
    await sell([{ saleOrderId: doc.id, unitPrice: 40, quantity: 1 }], cash(40));
    expect(await points()).toBe(10);

    const second = await saleOrder();
    await sell([{ saleOrderId: second.id, unitPrice: 40, quantity: 1 }], [{ method: 'CLIENT_ACCOUNT', amount: 40 }]);
    await payBack();
    expect(await points()).toBe(20);
  });

  it('a sale order paid item by item, then the rest, never pays points for the ineligible item', async () => {
    const doc = await saleOrder();
    const item = doc.lines.find((l) => l.productId === coffee)!;

    await sell([{ saleOrderId: doc.id, saleOrderLineId: item.id, unitPrice: 10, quantity: 1 }], cash(10));
    expect(await points()).toBe(10);

    await sell([{ saleOrderId: doc.id, unitPrice: 30, quantity: 1 }], cash(30));
    expect(await points()).toBe(10);
  });

  it('a subscription follows its product', async () => {
    const sub = await prisma.subscription.create({
      data: {
        clientId, productId: ticket, productName: 'Ticket', duration: 1, unit: 'MONTH',
        startDate: new Date(), endDate: new Date(), unitPrice: 30, subtotal: 30, taxAmount: 0, total: 30, status: 'DRAFT',
      },
    });

    await sell([{ subscriptionId: sub.id, unitPrice: 30, quantity: 1 }], cash(30));

    expect(await points()).toBe(0);
  });

  it('an invoice earns on its eligible lines', async () => {
    const line = (productId: string, total: number) => ({
      productId, productName: 'x', quantity: 1, unitPrice: total, subtotal: total, taxAmount: 0, total,
    });
    const invoice = await prisma.invoice.create({
      data: {
        clientId, type: 'INVOICE', status: 'POSTED', invoiceDate: new Date(), total: 40, year: 2026, sequence: 1,
        lines: { create: [line(coffee, 10), line(ticket, 30)] },
      },
    });

    await sell([{ invoiceId: invoice.id, unitPrice: 40, quantity: 1 }], cash(40));

    expect(await points()).toBe(10);
  });
});
