import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreditService } from '../credit/credit.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';
import { PosSaleOrderService } from './pos-sale-order.service';

/**
 * Cancelling an order that was put on the client account. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('cancelling an order put on the client account', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let saleOrders: PosSaleOrderService;
  let credits: CreditService;
  let clientId: string;
  let productId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async () => undefined } as never;
    const points = new StudentPointsService(prisma);
    orders = new PosOrderService(prisma, audit, points, { recordFromActivatedSubscription: async () => undefined } as never);
    saleOrders = new PosSaleOrderService(prisma, audit, points, { notifyClient: () => undefined } as never);
    credits = new CreditService(prisma, audit, { get: () => ({}) } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "Reservation","Room","InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } })).id;
    productId = (await prisma.posProduct.create({ data: { name: 'Café', price: 25, stockQty: 8, type: 'STOCKABLE' } })).id;
  });

  /** A confirmed order of two coffees: the stock is already taken. */
  const order = () =>
    prisma.saleOrder.create({
      data: {
        clientId,
        status: 'CONFIRMED',
        total: 50,
        lines: { create: [{ productId, productName: 'Café', quantity: 2, unitPrice: 25, subtotal: 50, taxAmount: 0, total: 50 }] },
      },
    });
  const sell = (saleOrderId: string, method: 'CASH' | 'CLIENT_ACCOUNT', amount: number) =>
    orders.create({
      creditClientId: clientId,
      lines: [{ saleOrderId, quantity: 1, unitPrice: amount }],
      payments: [{ method, amount }],
    } as never);
  const debts = async () =>
    (await prisma.credit.findMany({ where: { clientId, deletedAt: null } })).reduce((sum, c) => sum + Number(c.amount), 0);
  const stock = async () => Number((await prisma.posProduct.findUniqueOrThrow({ where: { id: productId } })).stockQty);
  const stored = (id: string) => prisma.saleOrder.findUniqueOrThrow({ where: { id } });

  it('takes the debt off and returns the stock once', async () => {
    const { id } = await order();
    await sell(id, 'CLIENT_ACCOUNT', 50);
    expect(await saleOrders.getById(id)).toMatchObject({ onAccount: 50 });

    await saleOrders.cancel(id);

    expect(await debts()).toBe(0);
    expect(await stored(id)).toMatchObject({ status: 'CANCELLED' });
    expect(Number((await stored(id)).amountPaid)).toBe(0);
    expect(await stock()).toBe(10);
    await expect(saleOrders.cancel(id)).rejects.toThrow('already cancelled');
    expect(await stock()).toBe(10);
  });

  it('is refused once part of the debt was repaid, and changes nothing', async () => {
    const { id } = await order();
    await sell(id, 'CLIENT_ACCOUNT', 50);
    const credit = await prisma.credit.findFirstOrThrow({ where: { clientId } });
    await credits.addPayment(credit.id, { amount: 10, date: new Date().toISOString() } as never);

    await expect(saleOrders.cancel(id)).rejects.toThrow('repaid on the client account');

    expect(await debts()).toBe(50);
    expect(await stored(id)).toMatchObject({ status: 'CONFIRMED' });
    expect(await stock()).toBe(8);
  });

  it('still asks for a refund when the till took some of the money', async () => {
    const { id } = await order();
    await sell(id, 'CASH', 20);
    await sell(id, 'CLIENT_ACCOUNT', 30);

    await expect(saleOrders.cancel(id)).rejects.toThrow('Refund the payments of this order');

    expect(await debts()).toBe(30);
    expect(await stored(id)).toMatchObject({ status: 'CONFIRMED' });
  });

  it('cancels a partly paid order whose payment was all on the account', async () => {
    const { id } = await order();
    await sell(id, 'CLIENT_ACCOUNT', 20);

    await saleOrders.cancel(id);

    expect(await debts()).toBe(0);
    expect(await stored(id)).toMatchObject({ status: 'CANCELLED' });
  });

  it('frees a room booked on the account, which is no longer paid', async () => {
    const room = await prisma.room.create({ data: { name: 'Salle 1', capacity: 8, pricePerHour: 25 } });
    const { id } = await order();
    await prisma.reservation.create({
      data: {
        roomId: room.id, clientId, saleOrderId: id, price: 50,
        startAt: new Date('2099-12-18T13:00:00Z'), endAt: new Date('2099-12-18T15:00:00Z'),
      },
    });
    await sell(id, 'CLIENT_ACCOUNT', 50);
    await prisma.reservation.updateMany({ data: { isPaid: true, paidAt: new Date() } });

    await saleOrders.cancel(id);

    expect(await prisma.reservation.findFirstOrThrow()).toMatchObject({ status: 'CANCELLED', isPaid: false, paidAt: null });
  });
});
