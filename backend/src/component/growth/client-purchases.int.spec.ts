import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosOrderService } from '../pos/pos-order.service';
import { StudentPointsService } from '../student/student-points.service';
import { clientHistory } from './client-history';

/** What a client bought, counted once whatever the way it was paid. Throwaway local database only (it empties tables). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const PRICE = 28;

suite('what a client bought', () => {
  let prisma: PrismaService;
  let till: PosOrderService;
  let clientId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    till = new PosOrderService(prisma, { log: async () => undefined } as never, new StudentPointsService(prisma), {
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
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Sarra', lastName: 'Test' } })).id;
  });

  type Payments = { method: string; amount: number }[];
  type Line = { id: string; subscriptionId?: string | null };
  type Sale = { id: string; lines: Line[] };
  const sell = (lines: object[], payments: Payments) =>
    till.create({ creditClientId: clientId, lines, payments } as never) as unknown as Promise<Sale>;
  const pay = (line: object, payments: Payments) =>
    sell([{ quantity: 1, unitPrice: payments.reduce((sum, payment) => sum + payment.amount, 0), ...line }], payments);
  const refund = (sale: Sale, line: Line = sale.lines[0]) =>
    till.refund(sale.id, { lines: [{ lineId: line.id, quantity: 1 }], method: 'CASH' } as never);
  /** The client comes back to pay what was left on the account. */
  const repay = async () => {
    for (const debt of await prisma.credit.findMany({ where: { clientId, deletedAt: null } })) {
      await pay({ creditId: debt.id }, [{ method: 'CASH', amount: Number(debt.amount) }]);
    }
  };
  const history = () => clientHistory(prisma, clientId, new Date(Date.now() + 60_000));
  const spent = async () => (await history()).spent;

  const pass = async () =>
    (
      await prisma.subscription.create({
        data: {
          clientId,
          status: 'DRAFT',
          productName: 'Abonnement 7 J',
          duration: 7,
          unit: 'DAY',
          startDate: new Date('2026-12-22'),
          endDate: new Date('2026-12-28'),
          unitPrice: PRICE,
          subtotal: PRICE,
          taxAmount: 0,
          total: PRICE,
        },
      })
    ).id;
  const saleOrder = async () => (await prisma.saleOrder.create({ data: { clientId, status: 'CONFIRMED', total: PRICE } })).id;
  const invoice = async (origin: { saleOrderId?: string; subscriptionId?: string } = {}) =>
    (
      await prisma.invoice.create({
        data: { clientId, type: 'INVOICE', status: 'POSTED', invoiceDate: new Date(), total: PRICE, year: 2026, sequence: 7, ...origin },
      })
    ).id;
  const BOUGHT: Record<string, () => Promise<object>> = {
    goods: async () => ({ productId: (await prisma.posProduct.create({ data: { name: 'Express', price: PRICE, stockQty: 9 } })).id }),
    'a day at the desk': async () => ({ productId: (await prisma.posProduct.create({ data: { name: 'Abonnement Journée Complet', price: PRICE } })).id }),
    'an order': async () => ({ saleOrderId: await saleOrder() }),
    'an invoice': async () => ({ invoiceId: await invoice() }),
    'the invoice of an order': async () => ({ invoiceId: await invoice({ saleOrderId: await saleOrder() }) }),
    'a pass': async () => ({ subscriptionId: await pass() }),
    'the invoice of a pass': async () => ({ invoiceId: await invoice({ subscriptionId: await pass() }) }),
  };
  const cash = (amount: number) => ({ method: 'CASH', amount });
  const account = (amount: number) => ({ method: 'CLIENT_ACCOUNT', amount });

  describe.each(Object.keys(BOUGHT))('%s', (name) => {
    it.each([
      ['with money', [cash(PRICE)]],
      ['on the account', [account(PRICE)]],
      ['half and half', [cash(10), account(PRICE - 10)]],
    ])('counts once when it is paid %s, and not again when the debt is repaid', async (_how, payments) => {
      await pay(await BOUGHT[name](), payments);
      expect(await spent()).toBe(PRICE);
      await repay();
      expect(await spent()).toBe(PRICE);
    });

    it.each([
      ['with money', [cash(PRICE)]],
      ['half and half', [cash(10), account(PRICE - 10)]],
    ])('is no purchase any more once refunded, when it was paid %s', async (_how, payments) => {
      await refund(await pay(await BOUGHT[name](), payments));
      expect(await history()).toMatchObject({ spent: 0, firstDay: null, lastDay: null });
    });
  });

  it.each(['an order', 'an invoice', 'the invoice of an order', 'a pass', 'the invoice of a pass'])(
    'counts %s once after a deposit, with the rest moved to the account',
    async (name) => {
      await pay({ ...(await BOUGHT[name]()), creditRemainder: true }, [cash(10)]);
      expect(await spent()).toBe(PRICE);
      await repay();
      expect(await spent()).toBe(PRICE);
    },
  );

  it('counts a pass and goods of one sale, partly on the account', async () => {
    const sale = await sell(
      [
        { subscriptionId: await pass(), quantity: 1, unitPrice: PRICE },
        { ...(await BOUGHT.goods()), quantity: 1, unitPrice: 100 },
      ],
      [cash(PRICE), account(100)],
    );
    expect(await spent()).toBe(PRICE + 100);
    await refund(sale, sale.lines.find((line) => line.subscriptionId)); // the lines come back in any order
    expect(await spent()).toBe(100);
  });

  it('takes off the part that was refunded', async () => {
    const goods = await BOUGHT.goods();
    await refund(await sell([{ ...goods, quantity: 4, unitPrice: 5 }], [cash(12), account(8)]));
    expect(await spent()).toBe(15);
  });

  // Until October 2026 the till kept the whole price in the sale, and tied the debt to its payment.
  it('does not add the debt of an old sale, which holds the whole price already', async () => {
    const debt = await prisma.credit.create({
      data: { clientId, date: new Date('2026-10-09'), amount: PRICE - 10, description: 'Caisse - Commande 00042' },
    });
    await prisma.posOrder.create({
      data: {
        sessionId: (await prisma.posSession.findFirstOrThrow()).id,
        creditClientId: clientId,
        total: PRICE,
        amountPaid: PRICE,
        lines: { create: [{ productName: 'Express', quantity: 1, unitPrice: PRICE, total: PRICE }] },
        payments: { create: [{ method: 'CASH', amount: 10 }, { method: 'CLIENT_ACCOUNT', amount: PRICE - 10, creditId: debt.id }] },
      },
    });
    expect(await spent()).toBe(PRICE);
  });
});
