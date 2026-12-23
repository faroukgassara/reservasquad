import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreditService } from '../credit/credit.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';
import { PosSubscriptionService } from './pos-subscription.service';
import { addDays, ESPACE_ENTER_NOTE, todayDateOnly, tunisDateOnly } from './pos.utils';

/**
 * A pass from the till to its end: activated late, refunded, cancelled. Throwaway local database
 * only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('the life of a pass', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let passes: PosSubscriptionService;
  let credits: CreditService;
  let clientId: string;
  const today = todayDateOnly();
  const logged: { entityType: string; action: string }[] = [];

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async (entry: never) => void logged.push(entry) } as never;
    const points = new StudentPointsService(prisma);
    const presence = { recordFromActivatedSubscription: async () => undefined } as never;
    orders = new PosOrderService(prisma, audit, points, presence);
    credits = new CreditService(prisma, audit, { get: () => ({}) } as never);
    // Only what cancelling and activating use.
    passes = Object.assign(Object.create(PosSubscriptionService.prototype), {
      prismaService: prisma, auditService: audit, studentPointsService: points, presenceService: presence,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    logged.length = 0;
    await prisma.$executeRawUnsafe(
      'TRUNCATE "InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","Subscription","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } })).id;
  });

  const week = (startDate = today, extra: object = {}) =>
    prisma.subscription.create({
      data: {
        clientId, status: 'DRAFT', productName: 'Abonnement 7 J', duration: 1, unit: 'WEEK',
        startDate, endDate: addDays(startDate, 6), unitPrice: 28, subtotal: 28, taxAmount: 0, total: 28, ...extra,
      },
    });
  const invoice = (subscriptionId: string, status: 'DRAFT' | 'POSTED') =>
    prisma.invoice.create({
      data: { clientId, subscriptionId, status, year: 2099, sequence: 1, invoiceDate: new Date(), untaxed: 28, total: 28 },
    });
  const pay = (line: object, payments: { method: string; amount: number }[]) =>
    orders.create({
      creditClientId: clientId,
      lines: [{ quantity: 1, unitPrice: payments.reduce((sum, p) => sum + p.amount, 0), ...line }],
      payments,
    } as never) as Promise<{ id: string; lines: { id: string }[] }>;
  const cash = (line: object, amount = 28) => pay(line, [{ method: 'CASH', amount }]);
  const account = (line: object, amount = 28) => pay(line, [{ method: 'CLIENT_ACCOUNT', amount }]);
  const refund = (sale: { id: string; lines: { id: string }[] }, quantity = 1) =>
    orders.refund(sale.id, { method: 'CASH', lines: [{ lineId: sale.lines[0].id, quantity }] } as never);
  const stored = async (id: string) => {
    const row = await prisma.subscription.findUniqueOrThrow({ where: { id } });
    return { status: row.status, paid: Number(row.amountPaid), start: row.startDate, end: row.endDate };
  };
  const debts = () => prisma.credit.count({ where: { clientId, deletedAt: null } });

  describe('activated after its first day', () => {
    // Before 6 in the morning the till still counts the day before.
    const tillDay = tunisDateOnly(new Date(Date.now() - 6 * 60 * 60 * 1000));
    const late = addDays(tillDay, -2);
    const full = { status: 'ACTIVE', start: tillDay, end: addDays(tillDay, 6) };

    it('gets all its days when paid at the till', async () => {
      const { id } = await week(late);
      await cash({ subscriptionId: id });
      expect(await stored(id)).toMatchObject(full);
    });

    it('gets all its days when put on the account', async () => {
      const { id } = await week(late);
      await account({ subscriptionId: id });
      expect(await stored(id)).toMatchObject(full);
    });

    it('gets all its days when its invoice is paid, in cash or on the account', async () => {
      const first = await week(late);
      await cash({ invoiceId: (await invoice(first.id, 'POSTED')).id });
      expect(await stored(first.id)).toMatchObject(full);
      await prisma.invoice.deleteMany({ where: { payments: { none: {} } } });
      const second = await week(late);
      await prisma.invoice.updateMany({ data: { sequence: 2 } });
      await account({ invoiceId: (await invoice(second.id, 'POSTED')).id });
      expect(await stored(second.id)).toMatchObject(full);
    });

    it('gets all its days when activated by hand', async () => {
      const { id } = await week(late);
      await passes.activate(id);
      expect(await stored(id)).toMatchObject(full);
    });

    it('keeps the dates of a pass that starts today or later', async () => {
      const now = await week();
      const later = await week(addDays(today, 3));
      await cash({ subscriptionId: now.id });
      await cash({ subscriptionId: later.id });
      expect(await stored(now.id)).toMatchObject({ start: today, end: addDays(today, 6) });
      expect(await stored(later.id)).toMatchObject({ start: addDays(today, 3), end: addDays(today, 9) });
    });

    it('is still linked to the pass it renews', async () => {
      const previous = await week(addDays(late, -7), { status: 'ACTIVE' });
      const { id } = await week(late, { note: ESPACE_ENTER_NOTE });
      await cash({ subscriptionId: id });
      expect(await stored(id)).toMatchObject(full);
      expect(await prisma.subscription.findUniqueOrThrow({ where: { id } })).toMatchObject({ renewedFromId: previous.id });
    });
  });

  describe('refunded', () => {
    it('no longer opens the door', async () => {
      const { id } = await week();
      await refund(await cash({ subscriptionId: id }));
      expect(await stored(id)).toMatchObject({ status: 'DRAFT', paid: 0 });
    });

    it('no longer opens the door when its invoice was paid and refunded', async () => {
      const { id } = await week();
      await refund(await cash({ invoiceId: (await invoice(id, 'POSTED')).id }));
      expect(await stored(id)).toMatchObject({ status: 'DRAFT', paid: 0 });
    });

    it('no longer opens the door when part of it was on the account', async () => {
      const { id } = await week();
      await refund(await pay({ subscriptionId: id }, [{ method: 'CASH', amount: 10 }, { method: 'CLIENT_ACCOUNT', amount: 18 }]));
      expect(await stored(id)).toMatchObject({ status: 'DRAFT', paid: 0 });
      expect(await debts()).toBe(0);
    });

    it('stays active while part of it is still paid', async () => {
      const { id } = await week();
      await cash({ subscriptionId: id }, 20);
      await refund(await cash({ subscriptionId: id }, 8));
      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', paid: 20 });
    });

    it('gives no extra days when collected again', async () => {
      const start = addDays(today, -4);
      const { id } = await week(start, { status: 'ACTIVE', activatedAt: start });
      await refund(await cash({ subscriptionId: id }));
      await cash({ subscriptionId: id });
      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', start, end: addDays(start, 6) });
    });

    it('gives no extra days either after its debt was deleted', async () => {
      const start = addDays(today, -4);
      const { id } = await week(start, { status: 'ACTIVE', activatedAt: start });
      await account({ subscriptionId: id });
      await credits.deleteCredit((await prisma.credit.findFirstOrThrow({ where: { deletedAt: null } })).id);
      await account({ subscriptionId: id });
      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', start, end: addDays(start, 6) });
    });
  });

  describe('cancelled', () => {
    it('takes its debt off the account, and says so in the history', async () => {
      const { id } = await week();
      await invoice(id, 'DRAFT');
      await account({ subscriptionId: id });
      logged.length = 0;

      await passes.cancel(id);

      expect(await stored(id)).toMatchObject({ status: 'CANCELLED', paid: 0 });
      expect(await debts()).toBe(0);
      expect(logged).toContainEqual(expect.objectContaining({ entityType: 'CREDIT', action: 'DELETE' }));
    });

    it('is refused once part of the debt was repaid, and changes nothing', async () => {
      const { id } = await week();
      await account({ subscriptionId: id });
      const { id: creditId } = await prisma.credit.findFirstOrThrow();
      await credits.addPayment(creditId, { amount: 5, date: new Date().toISOString() } as never);

      await expect(passes.cancel(id)).rejects.toThrow('repaid on the client account');

      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', paid: 28 });
      expect(await debts()).toBe(1);
    });

    it('still asks for a refund when the till took some of the money', async () => {
      const { id } = await week();
      await cash({ subscriptionId: id }, 10);
      await account({ subscriptionId: id }, 18);

      await expect(passes.cancel(id)).rejects.toThrow('payments from the register');

      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', paid: 28 });
      expect(await debts()).toBe(1);
    });

    it('works after a refund', async () => {
      const { id } = await week();
      await refund(await cash({ subscriptionId: id }));
      await passes.cancel(id);
      expect(await stored(id)).toMatchObject({ status: 'CANCELLED', paid: 0 });
    });
  });
});
