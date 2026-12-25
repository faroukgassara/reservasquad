import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProductAnalyticsService } from '../analytics/product-analytics.service';
import { createRoomOrder, roomOrderLine } from '../reservation/room-order';
import { StudentPointsService } from '../student/student-points.service';
import { PosCatalogService } from './pos-catalog.service';
import { PosInvoiceService } from './pos-invoice.service';
import { PosOrderService } from './pos-order.service';
import { PosProductStatsService } from './pos-product-stats.service';
import { PosReportService } from './pos-report.service';
import { PosSaleOrderService } from './pos-sale-order.service';
import { buildDocumentLines, ESPACE_REWARD_NOTE, round3 } from './pos.utils';

/**
 * What was sold, in the sense of GLOSSARY.md, on every screen that shows it: Sales details, Sales Analytics
 * and Products > Statistics must say the same. Throwaway local database only (it empties tables).
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const DAY = '2026-03-02';
const NEXT_DAY = '2026-03-03';
const FUTURE_DAY = '2099-03-02';

type Figures = Record<string, [units: number, money: number]>;
type Line = {
  productId?: string;
  saleOrderId?: string;
  saleOrderLineId?: string;
  subscriptionId?: string;
  invoiceId?: string;
  creditId?: string;
  quantity?: number;
  unitPrice: number;
  discountPct?: number;
  creditRemainder?: boolean;
};
type Sale = { id: string; lines: { id: string; productName: string; quantity: unknown }[] };
type Item = { productName: string; quantity: number; unitPrice: number; taxRate?: number };

/** The same things, for a part of the money. */
const part = (sold: Figures, share: number): Figures =>
  Object.fromEntries(
    Object.entries(sold).map(([name, [units, money]]) => [name, [round3(units * share), round3(money * share)]]),
  );
const byName = (rows: { name: string; units: number; money: number }[]): Figures => {
  const figures: Figures = {};
  for (const { name, units, money } of rows) {
    const [unitsBefore, moneyBefore] = figures[name] ?? [0, 0];
    figures[name] = [round3(unitsBefore + units), round3(moneyBefore + money)];
  }
  return Object.fromEntries(Object.entries(figures).filter(([, [units, money]]) => units !== 0 || money !== 0));
};

suite('what was sold, on every screen', () => {
  let prisma: PrismaService;
  let till: PosOrderService;
  let saleOrders: PosSaleOrderService;
  let invoices: PosInvoiceService;
  let details: PosReportService;
  let analytics: ProductAnalyticsService;
  let catalogue: PosCatalogService;
  let statistics: PosProductStatsService;
  let clientId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async () => undefined } as never;
    const points = new StudentPointsService(prisma);
    till = new PosOrderService(prisma, audit, points, { recordFromActivatedSubscription: async () => undefined } as never);
    saleOrders = new PosSaleOrderService(prisma, audit, points, {} as never);
    invoices = new PosInvoiceService(prisma, audit);
    details = new PosReportService(prisma);
    analytics = new ProductAnalyticsService(prisma);
    catalogue = new PosCatalogService(prisma, {} as never, audit);
    statistics = new PosProductStatsService(prisma, catalogue);
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "Reservation","Room","InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","Subscription","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Sarra', lastName: 'Test' } })).id;
  });

  // What the client can buy.
  const product = async (name: string, price: number, extra: object = {}) =>
    (
      (await prisma.posProduct.findFirst({ where: { name } })) ??
      (await prisma.posProduct.create({ data: { name, price, stockQty: 50, ...extra } }))
    ).id;
  const itemsOf = (items: Item[]) =>
    Promise.all(items.map(async (item) => ({ ...item, productId: await product(item.productName, item.unitPrice) })));
  const pass = async (price: { total: number; unitPrice?: number; discountType?: 'AMOUNT'; discountAmount?: number }) =>
    (
      await prisma.subscription.create({
        data: {
          clientId,
          status: 'DRAFT',
          productId: await product('Abonnement 7 J', price.total),
          productName: 'Abonnement 7 J',
          duration: 7,
          unit: 'DAY',
          startDate: new Date(DAY),
          endDate: new Date('2026-03-08'),
          unitPrice: price.total,
          subtotal: price.total,
          taxAmount: 0,
          ...price,
        },
      })
    ).id;
  const order = async (items: Item[]) => {
    const { lines, untaxed, taxTotal, total } = buildDocumentLines(await itemsOf(items));
    return prisma.saleOrder.create({
      data: { clientId, status: 'CONFIRMED', untaxed, taxTotal, total, lines: { create: lines } },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
  };
  const booking = async (price: number) => {
    const [startAt, endAt] = [new Date(`${DAY}T13:00:00Z`), new Date(`${DAY}T15:00:00Z`)];
    const room = await prisma.room.create({ data: { name: 'Salle 1', capacity: 8, pricePerHour: price / 2 } });
    const name = roomOrderLine(room.name, startAt, endAt);
    const { id } = await createRoomOrder(prisma, { clientId, name, price });
    await prisma.reservation.create({ data: { roomId: room.id, clientId, title: 'Sarra', startAt, endAt, saleOrderId: id } });
    return id;
  };
  const invoice = async (items: Item[]) => {
    const { id } = await invoices.create({ clientId, invoiceDate: DAY, lines: await itemsOf(items) } as never);
    return (await invoices.post(id)).id;
  };
  const invoiceOf = async (saleOrderId: string) => {
    await saleOrders.createInvoice(saleOrderId);
    return (await invoices.post((await prisma.invoice.findFirstOrThrow({ where: { saleOrderId } })).id)).id;
  };

  // What the cashier does.
  const sell = (lines: Line[], { onAccount = 0 } = {}) => {
    const priced = lines.map((line) => ({ quantity: 1, discountPct: 0, ...line }));
    const total = priced.reduce((sum, l) => sum + round3(l.quantity * l.unitPrice * (1 - l.discountPct / 100)), 0);
    const payments = [
      { method: 'CASH', amount: round3(total - onAccount) },
      { method: 'CLIENT_ACCOUNT', amount: onAccount },
    ].filter(({ method, amount }) => amount > 0 || (method === 'CASH' && total === 0));
    return till.create({ creditClientId: clientId, lines: priced, payments } as never) as unknown as Promise<Sale>;
  };
  const payBack = async (amount?: number) => {
    const debts = await prisma.credit.findMany({ where: { clientId, deletedAt: null } });
    return sell(debts.map((debt) => ({ creditId: debt.id, unitPrice: amount ?? Number(debt.amount) })));
  };
  const refund = (sale: Sale, lines = sale.lines.map((line) => ({ lineId: line.id, quantity: Number(line.quantity) }))) =>
    till.refund(sale.id, { method: 'CASH', lines } as never) as unknown as Promise<Sale>;
  /** Closes the till on that day, as if its tickets had been made then, and opens it again. */
  const closeOn = async (day: string) => {
    const at = (hour: string) => new Date(`${day}T${hour}:00:00Z`);
    const { id } = await prisma.posSession.findFirstOrThrow({ where: { status: 'OPEN' } });
    await prisma.posOrder.updateMany({ where: { sessionId: id }, data: { createdAt: at('15') } });
    await prisma.posSession.update({ where: { id }, data: { status: 'CLOSED', openedAt: at('08'), closedAt: at('20') } });
    await prisma.posSession.create({ data: { openingCash: 0 } });
    return id;
  };

  // What the screens say.
  const detailsOf = (day: string) => details.salesDetails({ from: `${day}T00:00:00Z`, to: `${day}T23:59:59Z` });
  const onEveryScreen = async (day: string) => {
    const range = { startDate: day, endDate: day };
    const products = await prisma.posProduct.findMany({ select: { id: true, name: true } });
    const analysed = await analytics.getProductAnalytics(range as never);
    const counted = await statistics.getProductsStats(products.map(({ id }) => id).join(','), range);
    return {
      details: byName((await detailsOf(day)).products.map((p) => ({ name: p.name, units: p.quantity, money: p.total }))),
      analytics: byName(
        analysed.topSellingByRevenue.map((p) => ({ name: p.productName, units: p.unitsSold, money: p.totalRevenue })),
      ),
      statistics: byName(
        counted.map((p) => ({
          name: products.find(({ id }) => id === p.productId)!.name,
          units: p.unitsSold,
          money: p.revenue,
        })),
      ),
      collected: analysed.summary.totalRevenue,
    };
  };
  const expectSold = async (day: string, sold: Figures) => {
    const inCatalogue = (await prisma.posProduct.findMany({ select: { name: true } })).map(({ name }) => name);
    expect(await onEveryScreen(day)).toEqual({
      details: sold,
      analytics: sold,
      statistics: Object.fromEntries(Object.entries(sold).filter(([name]) => inCatalogue.includes(name))),
      collected: round3(Object.values(sold).reduce((sum, [, money]) => sum + money, 0)),
    });
  };

  /** The ways to buy for 10 DT: the ticket line, and what it is called once sold. */
  const BOUGHT: Record<string, () => Promise<{ line: Line; sold: Figures }>> = {
    goods: async () => ({
      line: { productId: await product('Café', 2.5), quantity: 4, unitPrice: 2.5 },
      sold: { Café: [4, 10] },
    }),
    'a pass': async () => ({
      line: { subscriptionId: await pass({ total: 10 }), unitPrice: 10 },
      sold: { 'Abonnement 7 J': [1, 10] },
    }),
    'an app order': async () => ({
      line: {
        saleOrderId: (
          await order([
            { productName: 'Café', quantity: 2, unitPrice: 2.5 },
            { productName: 'Panini', quantity: 1, unitPrice: 5 },
          ])
        ).id,
        unitPrice: 10,
      },
      sold: { Café: [2, 5], Panini: [1, 5] },
    }),
    'a room': async () => ({ line: { saleOrderId: await booking(10), unitPrice: 10 }, sold: { 'Salle 1': [1, 10] } }),
    'an invoice': async () => ({
      line: {
        invoiceId: await invoice([
          { productName: 'Café', quantity: 2, unitPrice: 2.5 },
          { productName: 'Panini', quantity: 1, unitPrice: 4 },
        ]),
        unitPrice: 10,
      },
      sold: { Café: [2, 5], Panini: [1, 4], 'Timbre fiscal': [1, 1] },
    }),
  };

  describe.each(Object.keys(BOUGHT))('%s', (name) => {
    it('is sold the day the till takes the money, and taken off the day it is given back', async () => {
      const { line, sold } = await BOUGHT[name]();
      const sale = await sell([line]);
      await closeOn(DAY);
      await refund(sale);
      await closeOn(NEXT_DAY);

      await expectSold(DAY, sold);
      await expectSold(NEXT_DAY, part(sold, -1));
    });

    it('left on the account, is sold the day the client pays it back, under its own name', async () => {
      const { line, sold } = await BOUGHT[name]();
      await sell([line], { onAccount: 10 });
      await closeOn(DAY);
      const repayment = await payBack();
      await closeOn(NEXT_DAY);
      await expectSold(DAY, {});
      await expectSold(NEXT_DAY, sold);

      await refund(repayment);
      await closeOn('2026-03-04');
      await expectSold('2026-03-04', part(sold, -1));
    });

    it('4 DT paid and 6 DT on the account: 0.4 of it is sold, then 0.6 when the debt is paid', async () => {
      const { line, sold } = await BOUGHT[name]();
      await sell([line], { onAccount: 6 });
      await closeOn(DAY);
      await payBack(1);
      await payBack(5);
      await closeOn(NEXT_DAY);

      await expectSold(DAY, part(sold, 0.4));
      await expectSold(NEXT_DAY, part(sold, 0.6));
    });

    it('4 DT paid and 6 DT on the account, then given back: nothing is left sold', async () => {
      const { line, sold } = await BOUGHT[name]();
      const sale = await sell([line], { onAccount: 6 });
      await closeOn(DAY);
      await refund(sale);
      await closeOn(NEXT_DAY);

      await expectSold(NEXT_DAY, part(sold, -0.4));
    });
  });

  it.each(['a pass', 'an app order', 'a room', 'an invoice'])('%s paid in two parts is sold in two parts', async (name) => {
    const { line, sold } = await BOUGHT[name]();
    await sell([{ ...line, unitPrice: 4 }]);
    await closeOn(DAY);
    await sell([{ ...line, unitPrice: 6 }]);
    await closeOn(NEXT_DAY);

    await expectSold(DAY, part(sold, 0.4));
    await expectSold(NEXT_DAY, part(sold, 0.6));
  });

  it('counts whole units whatever the discount or the tax', async () => {
    const taxed = await order([{ productName: 'Panini', quantity: 2, unitPrice: 5, taxRate: 19 }]);
    await sell([
      { subscriptionId: await pass({ unitPrice: 100, discountType: 'AMOUNT', discountAmount: 10, total: 90 }), unitPrice: 90 },
      { productId: await product('Café', 2.5), quantity: 2, unitPrice: 2.5, discountPct: 20 },
      { productId: await product('Eau', 1), quantity: 1, unitPrice: 0 },
      { saleOrderId: taxed.id, unitPrice: 11.9 },
    ]);
    await closeOn(DAY);

    await expectSold(DAY, { 'Abonnement 7 J': [1, 90], Café: [2, 4], Eau: [1, 0], Panini: [2, 11.9] });
    expect((await detailsOf(DAY)).products).toEqual([
      { name: 'Abonnement 7 J', quantity: 1, unitPrice: 100, discountPct: 10, total: 90 },
      { name: 'Café', quantity: 2, unitPrice: 2.5, discountPct: 20, total: 4 },
      { name: 'Eau', quantity: 1, unitPrice: 0, discountPct: 0, total: 0 },
      { name: 'Panini', quantity: 2, unitPrice: 5, discountPct: 0, total: 11.9 },
    ]);
  });

  describe('an app order paid item by item', () => {
    const friends = () =>
      order([
        { productName: 'Allongé', quantity: 12, unitPrice: 1.5 },
        { productName: 'Panini', quantity: 1, unitPrice: 5 },
        { productName: 'Eau', quantity: 1, unitPrice: 0 },
      ]);

    it('counts the units of each item, not its line', async () => {
      const { id, lines } = await friends();
      await sell(lines.map((item) => ({ saleOrderId: id, saleOrderLineId: item.id, unitPrice: Number(item.total) })));
      await closeOn(DAY);

      await expectSold(DAY, { Allongé: [12, 18], Panini: [1, 5], Eau: [1, 0] });
    });

    it('counts only the item that is paid, then only the rest', async () => {
      const { id, lines } = await friends();
      await sell([{ saleOrderId: id, saleOrderLineId: lines[0].id, unitPrice: 6 }]);
      await closeOn(DAY);
      await sell([{ saleOrderId: id, unitPrice: 17 }]);
      await closeOn(NEXT_DAY);

      await expectSold(DAY, { Allongé: [4, 6] });
      await expectSold(NEXT_DAY, { Allongé: [8, 12], Panini: [1, 5], Eau: [1, 0] });
    });

    it('does not count an item again when the rest is paid with the invoice', async () => {
      const { id, lines } = await friends();
      const items = [lines[0], lines[2]];
      await sell(items.map((item) => ({ saleOrderId: id, saleOrderLineId: item.id, unitPrice: Number(item.total) })));
      await closeOn(DAY);
      await sell([{ invoiceId: await invoiceOf(id), unitPrice: 6 }]);
      await closeOn(NEXT_DAY);

      await expectSold(DAY, { Allongé: [12, 18], Eau: [1, 0] });
      await expectSold(NEXT_DAY, { Panini: [1, 5], 'Timbre fiscal': [1, 1] });
    });
  });

  it('a deposit on an order puts the rest on the account: it is sold when the client pays it', async () => {
    const { line, sold } = await BOUGHT['an app order']();
    await sell([{ ...line, unitPrice: 4, creditRemainder: true }]);
    await closeOn(DAY);
    await payBack();
    await closeOn(NEXT_DAY);

    await expectSold(DAY, part(sold, 0.4));
    await expectSold(NEXT_DAY, part(sold, 0.6));
  });

  it('several products partly on the account: a repayment goes to those the client kept', async () => {
    const sale = await sell(
      [
        { productId: await product('Café', 2.5), quantity: 2, unitPrice: 2.5 },
        { productId: await product('Panini', 5), unitPrice: 5 },
      ],
      { onAccount: 6 },
    );
    const panini = sale.lines.find((line) => line.productName.startsWith('Panini'))!;
    await refund(sale, [{ lineId: panini.id, quantity: 1 }]);
    await closeOn(DAY);
    await payBack();
    await closeOn(NEXT_DAY);

    await expectSold(DAY, { Café: [0.8, 2] });
    await expectSold(NEXT_DAY, { Café: [1.2, 3] });
  });

  it('the invoice of an order is refunded, then the order is paid: the first day does not change', async () => {
    const { line, sold } = await BOUGHT['an app order']();
    const sale = await sell([{ invoiceId: await invoiceOf(line.saleOrderId!), unitPrice: 11 }]);
    await closeOn(DAY);
    await refund(sale);
    await sell([line]);
    await closeOn(NEXT_DAY);

    await expectSold(DAY, { ...sold, 'Timbre fiscal': [1, 1] });
    await expectSold(NEXT_DAY, { 'Timbre fiscal': [-1, -1] });
  });

  describe('the invoice of an order settled another way only sells its stamp duty:', () => {
    const settle: Record<string, (line: Line) => Promise<unknown>> = {
      'paid at the till': (line) => sell([line]),
      'left on the account': (line) => sell([line], { onAccount: 10 }),
      'paid with points': (line) =>
        prisma.saleOrder.update({ where: { id: line.saleOrderId }, data: { note: ESPACE_REWARD_NOTE, amountPaid: 10 } }),
    };
    it.each([
      ['paid at the till', 'before'],
      ['paid at the till', 'after'],
      ['left on the account', 'before'],
      ['left on the account', 'after'],
      ['paid with points', 'before'],
    ])('%s %s it is made', async (how, when) => {
      const { line, sold } = await BOUGHT['an app order']();
      const early = when === 'after' ? await invoiceOf(line.saleOrderId!) : null;
      await settle[how](line);
      await closeOn(DAY);
      await sell([{ invoiceId: early ?? (await invoiceOf(line.saleOrderId!)), unitPrice: 1 }]);
      await closeOn(NEXT_DAY);

      await expectSold(DAY, how === 'paid at the till' ? sold : {});
      await expectSold(NEXT_DAY, { 'Timbre fiscal': [1, 1] });
    });
  });

  it('the invoice of a booking sells the room', async () => {
    await sell([{ invoiceId: await invoiceOf(await booking(30)), unitPrice: 31 }]);
    await closeOn(DAY);

    await expectSold(DAY, { 'Salle 1': [1, 30], 'Timbre fiscal': [1, 1] });
  });

  it('a debt written by hand is sold under its product, or under its own text', async () => {
    const debt = { clientId, date: new Date(DAY) };
    await prisma.credit.create({ data: { ...debt, amount: 5, productId: await product('Café', 2.5), quantity: 2, description: 'Avril' } });
    await prisma.credit.create({ data: { ...debt, amount: 7, description: 'Avance anniversaire' } });
    await payBack();
    await closeOn(DAY);

    await expectSold(DAY, { Café: [2, 5], 'Avance anniversaire': [1, 7] });
  });

  it('a product has one name, the one it has today', async () => {
    const id = await product('Cafe', 2.5);
    await sell([{ productId: id, unitPrice: 2.5 }]);
    await prisma.posProduct.update({ where: { id }, data: { name: 'Café' } });
    await sell([{ productId: id, unitPrice: 2.5 }]);
    await closeOn(DAY);

    await expectSold(DAY, { Café: [2, 5] });
  });

  /** Until 13 October 2026 the line kept the whole price, and the debt was a payment of the ticket. */
  it('an old ticket partly on the account sells the part that was paid', async () => {
    const debt = await prisma.credit.create({
      data: { clientId, date: new Date(DAY), amount: 3, description: 'Caisse - Commande 0001' },
    });
    const { id: sessionId } = await prisma.posSession.findFirstOrThrow();
    await prisma.posOrder.create({
      data: {
        sessionId,
        creditClientId: clientId,
        total: 5,
        amountPaid: 5,
        lines: {
          create: [
            { productId: await product('Café', 2.5), productName: 'Café', quantity: 2, unitPrice: 2.5, total: 5 },
            { productId: await product('Eau', 1), productName: 'Eau', quantity: 1, unitPrice: 0, total: 0 },
          ],
        },
        payments: { create: [{ method: 'CASH', amount: 2 }, { method: 'CLIENT_ACCOUNT', amount: 3, creditId: debt.id }] },
      },
    });
    await closeOn(DAY);
    await payBack();
    await closeOn(NEXT_DAY);

    await expectSold(DAY, { Café: [0.8, 2], Eau: [1, 0] });
    await expectSold(NEXT_DAY, { Café: [1.2, 3] });
    // The printed money stays what it was.
    expect(await detailsOf(DAY)).toMatchObject({
      total: 5,
      payments: [{ method: 'CASH', total: 2 }, { method: 'CLIENT_ACCOUNT', total: 3 }],
      taxes: [{ rate: 0, base: 5, tax: 0 }],
    });
  });

  it('Sales details: the money of the tickets, and one row for a product at one price', async () => {
    const cafe = { productId: await product('Café', 2.5), unitPrice: 2.5 };
    await sell([{ ...cafe, quantity: 6 }], { onAccount: 15 });
    await sell([{ ...cafe, quantity: 2 }], { onAccount: 3 });
    const sale = await sell([{ ...cafe, quantity: 4 }]);
    await refund(sale, [{ lineId: sale.lines[0].id, quantity: 1 }]);
    await payBack();
    const sessionId = await closeOn(DAY);

    const { from, to, session, ...printed } = await details.salesDetails({ sessionId });
    expect(printed).toEqual({
      ordersCount: 4,
      products: [{ name: 'Café', quantity: 11, unitPrice: 2.5, discountPct: 0, total: 27.5 }],
      payments: [{ method: 'CASH', total: 27.5 }],
      taxes: [{ rate: 0, base: 27.5, tax: 0 }],
      total: 27.5,
    });
    expect({ from, to, session: session?.id }).toEqual({
      from: new Date(`${DAY}T08:00:00Z`),
      to: new Date(`${DAY}T20:00:00Z`),
      session: sessionId,
    });
    expect((await detailsOf(DAY)).products).toEqual(printed.products);
  });

  it('a session counts once it is closed; its details can be printed before', async () => {
    const id = await product('Café', 2.5);
    await sell([{ productId: id, unitPrice: 2.5 }]);
    const { id: sessionId } = await prisma.posSession.findFirstOrThrow();

    expect((await details.salesDetails({ sessionId })).products).toMatchObject([{ name: 'Café', quantity: 1 }]);
    expect((await analytics.getProductAnalytics({} as never)).topSellingByQuantity).toEqual([]);
    expect(await statistics.getProductsStats(id, {})).toEqual([]);
    expect(await catalogue.getStockMovements(id)).toMatchObject({ sold: 0, soldOrdersCount: 0, stock: 49 });
  });

  it('ignores what is dated after today', async () => {
    const id = await product('Café', 2.5);
    await sell([{ productId: id, unitPrice: 2.5 }]);
    const sessionId = await closeOn(FUTURE_DAY);

    await expectSold(FUTURE_DAY, {});
    expect(await details.salesDetails({ sessionId })).toMatchObject({ ordersCount: 0, products: [], payments: [], total: 0 });
    expect((await analytics.getProductAnalytics({} as never)).summary).toMatchObject({ totalRevenue: 0, sessionsCount: 0 });
    expect(await statistics.getProductStats(id, {})).toMatchObject({ sales: { unitsSold: 0 }, trend: [], stock: { sold: 0 } });
  });

  it('the product card, the catalogue and the statistics count the same units', async () => {
    const id = await product('Café', 2.5);
    const { line } = await BOUGHT['an app order']();
    await sell([line]);
    await sell([{ productId: id, quantity: 3, unitPrice: 2.5 }]);
    await sell([{ productId: id, quantity: 9, unitPrice: 2.5 }], { onAccount: 22.5 });
    await closeOn(DAY);

    // 2 in the order and 3 at the till; the 9 on the account are out of the stock but not sold yet.
    expect(await catalogue.getStockMovements(id)).toMatchObject({ sold: 5, soldOrdersCount: 2, stock: 38 });
    expect(await statistics.getProductStats(id, {})).toMatchObject({
      sales: { unitsSold: 5, revenue: 12.5, ordersCount: 2, avgSellingPrice: 2.5 },
      trend: [{ key: '2026-03', unitsSold: 5, revenue: 12.5 }],
      stock: { sold: 5 },
    });
    expect(await statistics.getProductStats(id, { startDate: DAY, endDate: DAY })).toMatchObject({
      granularity: 'session',
      trend: [{ unitsSold: 5, revenue: 12.5 }],
    });
    // With the Panini of the order.
    expect(await statistics.getCatalogStats({})).toMatchObject({ sales: { unitsSold: 6, revenue: 17.5 }, stock: { sold: 6 } });
  });

  it('the statistics of the catalogue hold every type of product, and the stock of those that have one', async () => {
    const cafe = await product('Café', 2.5);
    const eau = await product('Eau', 1, { type: 'STOCKABLE' });
    await sell([{ productId: cafe, quantity: 3, unitPrice: 2.5 }, { productId: eau, unitPrice: 1 }]);
    await sell([(await BOUGHT['a pass']()).line]);
    await closeOn(DAY);

    const counted = async (type?: 'STOCKABLE' | 'CONSUMABLE') => {
      const { sales, stock } = await statistics.getCatalogStats({}, undefined, type);
      return [sales.unitsSold, stock.sold, stock.stock];
    };
    expect(await counted()).toEqual([5, 5, 49]);
    expect(await counted('STOCKABLE')).toEqual([1, 1, 49]);
    expect(await counted('CONSUMABLE')).toEqual([4, 4, 0]);
  });

  it('knows the margin of what the till sells, not of a pass or an app order', async () => {
    const id = await product('Café', 2.5, { cost: 1 });
    await sell([{ productId: id, quantity: 2, unitPrice: 2.5 }], { onAccount: 3 });
    await closeOn(DAY);
    await payBack();
    await sell([(await BOUGHT['an app order']()).line]);
    await closeOn(NEXT_DAY);

    const margin = async (day: string) => (await statistics.getProductsStats(id, { startDate: day, endDate: day }))[0];
    expect(await margin(DAY)).toMatchObject({ unitsSold: 0.8, revenue: 2, margin: 1.2, costCoveragePct: 100 });
    expect(await margin(NEXT_DAY)).toMatchObject({ unitsSold: 3.2, revenue: 8, margin: 1.8, costCoveragePct: 37.5 });
  });
});
