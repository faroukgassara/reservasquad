import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosOrderService } from '../pos/pos-order.service';
import { StudentPointsService } from '../student/student-points.service';
import { CreditService } from './credit.service';

/**
 * Deleting the debt of a pass, order or invoice put on the client account. Throwaway local
 * database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('deleting a debt left by a sale on the account', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let credits: CreditService;
  let clientId: string;
  const logged: { summary: string }[] = [];

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async (entry: never) => void logged.push(entry) } as never;
    orders = new PosOrderService(prisma, audit, new StudentPointsService(prisma), {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
    credits = new CreditService(prisma, audit, { get: () => ({}) } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    logged.length = 0;
    await prisma.$executeRawUnsafe(
      'TRUNCATE "Reservation","Room","InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","Subscription","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } })).id;
  });

  const pass = () =>
    prisma.subscription.create({
      data: {
        clientId, status: 'DRAFT', productName: 'Abonnement 1 mois', duration: 1, unit: 'MONTH',
        startDate: new Date('2099-01-01'), endDate: new Date('2099-01-31'),
        unitPrice: 88, subtotal: 88, taxAmount: 0, total: 88,
      },
    });
  const order = () => prisma.saleOrder.create({ data: { clientId, status: 'CONFIRMED', total: 50 } });
  const invoice = (origin: object, total: number, sequence = 1) =>
    prisma.invoice.create({
      data: {
        clientId, type: 'INVOICE', status: 'POSTED', year: 2099, sequence, invoiceDate: new Date(),
        untaxed: total, taxTotal: 0, total, ...origin,
      } as never,
    });
  const sell = (line: object, payments: { method: string; amount: number }[]) =>
    orders.create({
      creditClientId: clientId,
      lines: [{ quantity: 1, unitPrice: payments.reduce((sum, p) => sum + p.amount, 0), ...line }],
      payments,
    } as never);
  const onAccount = (line: object, amount: number) => sell(line, [{ method: 'CLIENT_ACCOUNT', amount }]);
  const debt = () => prisma.credit.findFirstOrThrow({ where: { clientId, deletedAt: null } });
  const storedPass = async (id: string) => {
    const { status, amountPaid, activatedAt } = await prisma.subscription.findUniqueOrThrow({ where: { id } });
    return { status, paid: Number(amountPaid), activated: activatedAt !== null };
  };
  const invoicePaid = async (id: string) => {
    const row = await prisma.invoice.findUniqueOrThrow({ where: { id }, include: { payments: true } });
    return { paid: Number(row.amountPaid), payments: row.payments.length };
  };

  it('makes the pass unpaid and no longer active, and it can be collected again', async () => {
    const { id } = await pass();
    await onAccount({ subscriptionId: id }, 88);
    expect(await storedPass(id)).toEqual({ status: 'ACTIVE', paid: 88, activated: true });

    await credits.deleteCredit((await debt()).id);

    expect(await storedPass(id)).toMatchObject({ status: 'DRAFT', paid: 0 });
    expect(logged.at(-1)!.summary).toContain('à encaisser');
    await onAccount({ subscriptionId: id }, 88);
    expect(await storedPass(id)).toEqual({ status: 'ACTIVE', paid: 88, activated: true });
  });

  it('keeps a pass active when the till really collected part of it', async () => {
    const { id } = await pass();
    await sell({ subscriptionId: id }, [{ method: 'CASH', amount: 30 }]);
    await onAccount({ subscriptionId: id }, 58);

    await credits.deleteCredit((await debt()).id);

    expect(await storedPass(id)).toEqual({ status: 'ACTIVE', paid: 30, activated: true });
  });

  it('is refused once part of it was repaid, and changes nothing', async () => {
    const { id } = await pass();
    await onAccount({ subscriptionId: id }, 88);
    const { id: creditId } = await debt();
    await credits.addPayment(creditId, { amount: 10, date: new Date().toISOString() } as never);

    await expect(credits.deleteCredit(creditId)).rejects.toThrow('Part of this debt was repaid');

    expect((await debt()).id).toBe(creditId);
    expect(await storedPass(id)).toEqual({ status: 'ACTIVE', paid: 88, activated: true });
  });

  it('takes the payment off the invoice of the pass', async () => {
    const { id } = await pass();
    const { id: invoiceId } = await invoice({ subscriptionId: id }, 88);
    await onAccount({ subscriptionId: id }, 88);
    expect(await invoicePaid(invoiceId)).toEqual({ paid: 88, payments: 1 });

    await credits.deleteCredit((await debt()).id);

    expect(await invoicePaid(invoiceId)).toEqual({ paid: 0, payments: 0 });
    expect(await storedPass(id)).toMatchObject({ status: 'DRAFT', paid: 0 });
  });

  it('follows a debt made from the invoice back to its pass', async () => {
    const { id } = await pass();
    const { id: invoiceId } = await invoice({ subscriptionId: id }, 88);
    await onAccount({ invoiceId }, 88);

    await credits.deleteCredit((await debt()).id);

    expect(await invoicePaid(invoiceId)).toEqual({ paid: 0, payments: 0 });
    expect(await storedPass(id)).toMatchObject({ status: 'DRAFT', paid: 0 });
  });

  it('makes an order and its room booking unpaid', async () => {
    const { id } = await order();
    const room = await prisma.room.create({ data: { name: 'Salle 1', capacity: 8, pricePerHour: 25 } });
    await prisma.reservation.create({
      data: {
        roomId: room.id, clientId, saleOrderId: id, price: 50,
        startAt: new Date('2099-12-18T13:00:00Z'), endAt: new Date('2099-12-18T15:00:00Z'),
      },
    });
    await onAccount({ saleOrderId: id }, 50);
    expect(await prisma.reservation.findFirstOrThrow()).toMatchObject({ isPaid: true });

    await credits.deleteCredit((await debt()).id);

    const stored = await prisma.saleOrder.findUniqueOrThrow({ where: { id } });
    expect({ status: stored.status, paid: Number(stored.amountPaid) }).toEqual({ status: 'CONFIRMED', paid: 0 });
    expect(await prisma.reservation.findFirstOrThrow()).toMatchObject({ status: 'CONFIRMED', isPaid: false, paidAt: null });
  });

  it('sends a sale paid partly in cash back to the till', async () => {
    const { id } = await pass();
    await sell({ subscriptionId: id }, [{ method: 'CASH', amount: 30 }, { method: 'CLIENT_ACCOUNT', amount: 58 }]);

    await expect(credits.deleteCredit((await debt()).id)).rejects.toThrow('refund that sale');

    expect(await storedPass(id)).toMatchObject({ status: 'ACTIVE', paid: 88 });
  });

  it("never touches another client's pass, and still deletes a debt written by hand", async () => {
    const other = await prisma.creditClient.create({ data: { firstName: 'Other', lastName: 'Client' } });
    const mine = await pass();
    await prisma.subscription.update({ where: { id: mine.id }, data: { clientId: other.id, status: 'ACTIVE', amountPaid: 88 } });
    const label = `Abonnement S${String(mine.number).padStart(5, '0')} - Abonnement 1 mois`;
    for (const description of [label, 'Café', null]) {
      const { id } = await prisma.credit.create({ data: { clientId, date: new Date(), amount: 88, description } });
      await credits.deleteCredit(id);
    }

    expect(await prisma.credit.count({ where: { deletedAt: null } })).toBe(0);
    expect(await storedPass(mine.id)).toMatchObject({ status: 'ACTIVE', paid: 88 });
  });

  it('undoes the sale once when deleted twice at the same time', async () => {
    const { id } = await pass();
    await sell({ subscriptionId: id }, [{ method: 'CASH', amount: 30 }]);
    await onAccount({ subscriptionId: id }, 29);
    await onAccount({ subscriptionId: id }, 29);
    const { id: creditId } = await debt();

    const results = await Promise.allSettled([credits.deleteCredit(creditId), credits.deleteCredit(creditId)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await storedPass(id)).toMatchObject({ status: 'ACTIVE', paid: 59 });
  });
});
