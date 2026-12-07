import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreditService } from '../credit/credit.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';

/**
 * A refund undoes everything the sale did: money, invoice payments and debt. Runs against a
 * throwaway local database only (it empties tables), with the migrations applied:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
// A real database, cold on the first run.
jest.setTimeout(30000);

type Sale = { id: string; total: unknown; lines: { id: string; total: unknown; unitPrice: unknown }[] };

suite('refunds reverse invoices and debts', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let credits: CreditService;
  let clientId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async () => undefined } as never;
    orders = new PosOrderService(prisma, audit, new StudentPointsService(prisma), {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
    credits = new CreditService(prisma, audit, { get: () => ({}) } as never);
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

  const sell = (lines: object[], payments: object[]) =>
    orders.create({ creditClientId: clientId, lines, payments } as never) as unknown as Promise<Sale>;
  const refund = (sale: Sale, quantity = 1, line = 0) =>
    orders.refund(sale.id, { lines: [{ lineId: sale.lines[line].id, quantity }], method: 'CASH' } as never);

  /** What the client still owes on their account. */
  const owes = async () => {
    const rows = await prisma.credit.findMany({
      where: { clientId, deletedAt: null },
      include: { payments: { where: { deletedAt: null } } },
    });
    const total = rows.reduce(
      (sum, c) => sum + Number(c.amount) - c.payments.reduce((paid, p) => paid + Number(p.amount), 0),
      0,
    );
    return Math.round(total * 1000) / 1000;
  };
  const coffee = (price = 10) => prisma.posProduct.create({ data: { name: 'Café', price, stockQty: 100, type: 'STOCKABLE' } });
  const saleOrder = (total: number) => prisma.saleOrder.create({ data: { clientId, status: 'CONFIRMED', total } });
  const invoiceFor = (total: number, origin: { saleOrderId?: string; subscriptionId?: string }) =>
    prisma.invoice.create({
      data: { clientId, type: 'INVOICE', status: 'POSTED', invoiceDate: new Date(), total, year: 2026, sequence: 1, ...origin },
    });
  const paid = async (invoiceId: string) => {
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { payments: true } });
    return { amountPaid: Number(invoice.amountPaid), payments: invoice.payments.length };
  };
  const orderPaid = async (id: string) => Number((await prisma.saleOrder.findUniqueOrThrow({ where: { id } })).amountPaid);

  /** The case from the audit: 2 × 10 at −10 %, 9 in cash and 9 on the account. */
  const halfOnAccount = async () => {
    const item = await coffee();
    return sell(
      [{ productId: item.id, quantity: 2, unitPrice: 10, discountPct: 10 }],
      [
        { method: 'CASH', amount: 9 },
        { method: 'CLIENT_ACCOUNT', amount: 9 },
      ],
    );
  };

  it('stores a part-account line that still adds up with its discount', async () => {
    const sale = await halfOnAccount();
    expect(Number(sale.lines[0].total)).toBe(9);
    expect(Number(sale.lines[0].unitPrice)).toBe(5);
    expect(await owes()).toBe(9);
  });

  it('a full refund returns what was paid and cancels the debt', async () => {
    const sale = await halfOnAccount();
    const back = (await refund(sale, 2)) as unknown as Sale;

    expect(Number(back.total)).toBe(-9);
    expect(await owes()).toBe(0);
  });

  it('refunding one of two returns half and halves the debt, then the rest', async () => {
    const sale = await halfOnAccount();

    expect(Number(((await refund(sale, 1)) as unknown as Sale).total)).toBe(-4.5);
    expect(await owes()).toBe(4.5);
    expect(Number(((await refund(sale, 1)) as unknown as Sale).total)).toBe(-4.5);
    expect(await owes()).toBe(0);
  });

  it('an old line stored without its discount applied twice is refunded for what it cost', async () => {
    const sale = await halfOnAccount();
    // How such lines were saved before the fix: price already discounted, discount kept.
    await prisma.posOrderLine.update({ where: { id: sale.lines[0].id }, data: { unitPrice: 4.5 } });

    expect(Number(((await refund(sale, 2)) as unknown as Sale).total)).toBe(-9);
  });

  it('keeps the millimes of a part left on the account', async () => {
    const item = await coffee(4.624);
    const sale = await sell(
      [{ productId: item.id, quantity: 1, unitPrice: 4.624 }],
      [
        { method: 'CASH', amount: 0.5 },
        { method: 'CLIENT_ACCOUNT', amount: 4.124 },
      ],
    );
    expect(await owes()).toBe(4.124);
    await refund(sale);
    expect(await owes()).toBe(0);
  });

  it('reverses the invoice payment of a sale order', async () => {
    const doc = await saleOrder(50);
    const invoice = await invoiceFor(50, { saleOrderId: doc.id });
    const sale = await sell([{ saleOrderId: doc.id, quantity: 1, unitPrice: 50 }], [{ method: 'CASH', amount: 50 }]);
    expect(await paid(invoice.id)).toEqual({ amountPaid: 50, payments: 1 });

    await refund(sale);

    expect(await paid(invoice.id)).toEqual({ amountPaid: 0, payments: 0 });
    expect(await orderPaid(doc.id)).toBe(0);
  });

  it('reverses a deposit whose rest went on the account', async () => {
    const doc = await saleOrder(50);
    const invoice = await invoiceFor(50, { saleOrderId: doc.id });
    const sale = await sell(
      [{ saleOrderId: doc.id, quantity: 1, unitPrice: 20, creditRemainder: true }],
      [{ method: 'CASH', amount: 20 }],
    );
    expect(await owes()).toBe(30);
    expect((await paid(invoice.id)).amountPaid).toBe(50);

    const back = (await refund(sale)) as unknown as Sale;

    expect(Number(back.total)).toBe(-20);
    expect(await owes()).toBe(0);
    expect(await paid(invoice.id)).toEqual({ amountPaid: 0, payments: 0 });
    expect(await orderPaid(doc.id)).toBe(0);
  });

  it('reverses the invoice payment of a subscription', async () => {
    const subscription = await prisma.subscription.create({
      data: {
        clientId, productName: 'Mensuel', duration: 1, unit: 'MONTH', startDate: new Date(), endDate: new Date(),
        unitPrice: 80, subtotal: 80, taxAmount: 0, total: 80, status: 'DRAFT',
      },
    });
    const invoice = await invoiceFor(80, { subscriptionId: subscription.id });
    const sale = await sell([{ subscriptionId: subscription.id, quantity: 1, unitPrice: 80 }], [{ method: 'BANK', amount: 80 }]);

    await refund(sale);

    expect(await paid(invoice.id)).toEqual({ amountPaid: 0, payments: 0 });
    expect(Number((await prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } })).amountPaid)).toBe(0);
  });

  it('reverses both parts of an invoice paid partly on the account', async () => {
    const invoice = await invoiceFor(40, {});
    const sale = await sell(
      [{ invoiceId: invoice.id, quantity: 1, unitPrice: 40 }],
      [
        { method: 'CASH', amount: 25 },
        { method: 'CLIENT_ACCOUNT', amount: 15 },
      ],
    );
    expect(await owes()).toBe(15);

    const back = (await refund(sale)) as unknown as Sale;

    expect(Number(back.total)).toBe(-25);
    expect(await owes()).toBe(0);
    expect(await paid(invoice.id)).toEqual({ amountPaid: 0, payments: 0 });
  });

  it('reverses a payment made before the invoice existed', async () => {
    const doc = await saleOrder(50);
    const sale = await sell([{ saleOrderId: doc.id, quantity: 1, unitPrice: 50 }], [{ method: 'CASH', amount: 50 }]);
    // Invoicing afterwards copies what was already paid onto the invoice, without a till line.
    const number = (await prisma.saleOrder.findUniqueOrThrow({ where: { id: doc.id } })).number;
    const invoice = await invoiceFor(50, { saleOrderId: doc.id });
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        amountPaid: 50,
        payments: { create: { date: new Date(), method: 'CASH', amount: 50, note: `Caisse - S${String(number).padStart(5, '0')}` } },
      },
    });

    await refund(sale);

    expect(await paid(invoice.id)).toEqual({ amountPaid: 0, payments: 0 });
  });

  it('is refused while the debt from the sale has been partly paid, and changes nothing', async () => {
    const sale = await halfOnAccount();
    const debt = await prisma.credit.findFirstOrThrow({ where: { clientId } });
    await credits.addPayment(debt.id, { amount: 4, date: '2026-12-07' } as never);

    await expect(refund(sale, 2)).rejects.toThrow('already been paid');

    expect(await owes()).toBe(5);
    expect(await prisma.posOrder.count({ where: { status: 'REFUND' } })).toBe(0);
  });
});
