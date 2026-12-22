import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { DailyIncomeService } from '../dailyIncome/daily-income.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';
import { PosSessionService } from './pos-session.service';

/**
 * Opening and closing the till while other things happen. Runs against a throwaway local database
 * only (it empties tables), with the migrations applied:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest till-session
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

suite('till session under concurrent requests', () => {
  let prisma: PrismaService;
  let sessions: PosSessionService;
  let orders: PosOrderService;
  let points: StudentPointsService;
  let productId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async () => undefined } as never;
    points = new StudentPointsService(prisma);
    sessions = new PosSessionService(prisma, audit, new DailyIncomeService(prisma, audit));
    orders = new PosOrderService(prisma, audit, points, {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    jest.restoreAllMocks();
    await prisma.$executeRawUnsafe(
      'TRUNCATE "DailyIncome","PosRequest","PosPayment","PosOrderLine","PosOrder","PosSession","PosSettings","StudentPointLedger","PosProduct" CASCADE',
    );
    await prisma.posSettings.create({ data: { id: 'default', syncDailyIncome: true } });
    productId = (await prisma.posProduct.create({ data: { name: 'Café', price: 10, stockQty: 100, type: 'STOCKABLE' } }))
      .id;
    await Promise.all(Array.from({ length: 6 }, () => prisma.$executeRawUnsafe('SELECT pg_sleep(0.05)')));
  });

  const sell = () =>
    orders.create({ lines: [{ productId, quantity: 1, unitPrice: 10 }], payments: [{ method: 'CASH', amount: 10 }] } as never);

  /** Everything the closed session says must match the sales stored in it. */
  async function expectTotalsToMatch(sessionId: string) {
    const session = await prisma.posSession.findUniqueOrThrow({ where: { id: sessionId } });
    const inSession = await prisma.posOrder.aggregate({ where: { sessionId }, _sum: { total: true } });
    const total = Number(inSession._sum.total ?? 0);
    expect(Number(session.expectedCash)).toBe(Number(session.openingCash) + total);
    const income = await prisma.dailyIncome.findFirst({ where: { posSessionId: sessionId } });
    expect(Number(income?.totalIncome ?? 0)).toBe(total);
  }

  it('two people opening the till at once get one open session', async () => {
    const results = await Promise.allSettled([sessions.open({}), sessions.open({})]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect((refused.reason as Error).message).toBe('A session is already open');
    expect(await prisma.posSession.count({ where: { status: 'OPEN' } })).toBe(1);
  });

  it('the database itself refuses a second open session', async () => {
    await sessions.open({});
    await expect(prisma.posSession.create({ data: { openingCash: 0 } })).rejects.toThrow();
  });

  it('a sale arriving while the till is closing is counted, or refused', async () => {
    const session = await sessions.open({});
    await sell();

    // A sale arrives just after the totals are added up, before the close is saved.
    const originalSummary = sessions.getSummary.bind(sessions);
    let late: Promise<PromiseSettledResult<unknown>[]> | undefined;
    jest.spyOn(sessions, 'getSummary').mockImplementation(async (...args: Parameters<typeof originalSummary>) => {
      const summary = await originalSummary(...args);
      late = Promise.allSettled([sell()]);
      await Promise.race([late, pause(500)]);
      return summary;
    });

    await sessions.close(session.id, { countedFloat: 0 });
    const [outcome] = await late!;

    if (outcome.status === 'rejected') expect((outcome.reason as Error).message).toBe('No open session');
    await expectTotalsToMatch(session.id);
  });

  it('a sale still being saved when the close starts is waited for and counted', async () => {
    const session = await sessions.open({});
    const award = points.awardPosPurchase.bind(points);
    // Keeps the sale's transaction open while the close request arrives.
    jest.spyOn(points, 'awardPosPurchase').mockImplementation(async (...args: Parameters<typeof award>) => {
      await pause(600);
      return award(...args);
    });

    const sale = sell();
    await pause(250);
    await sessions.close(session.id, { countedFloat: 0 });
    await sale;

    await expectTotalsToMatch(session.id);
  });

  describe('the cash difference', () => {
    /** Float 100 and one 500 DT cash sale: 600 should be there. */
    const dayWithSales = async () => {
      await prisma.posSettings.update({ where: { id: 'default' }, data: { defaultOpeningCash: 100 } });
      const session = await sessions.open({});
      await orders.create({
        lines: [{ productId, quantity: 50, unitPrice: 10 }],
        payments: [{ method: 'CASH', amount: 500 }],
      } as never);
      return session;
    };
    const close = async (countedFloat: number) => {
      const session = await dayWithSales();
      const closed = await sessions.close(session.id, { countedFloat });
      return {
        counted: Number(closed.countedCash),
        removed: Number(closed.removedCash),
        difference: Number(closed.difference),
      };
    };

    it('is zero when the float is left intact after setting the takings aside', async () => {
      expect(await close(100)).toEqual({ counted: 600, removed: 500, difference: 0 });
    });

    it('shows money that is missing on the float', async () => {
      expect(await close(40)).toEqual({ counted: 540, removed: 500, difference: -60 });
    });

    it('is exact to the millime', async () => {
      expect(await close(99.875)).toEqual({ counted: 599.875, removed: 500, difference: -0.125 });
    });

    it('does not hide takings left in the drawer', async () => {
      expect(await close(600)).toEqual({ counted: 1100, removed: 500, difference: 500 });
    });
  });

  it('two closes at once record the day once', async () => {
    const session = await sessions.open({});
    await sell();

    const results = await Promise.allSettled([
      sessions.close(session.id, { countedFloat: 0 }),
      sessions.close(session.id, { countedFloat: 999 }),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.dailyIncome.count()).toBe(1);
    await expectTotalsToMatch(session.id);
  });

  it('lists the sessions with the cash of the closed ones and of the open one', async () => {
    const first = await sessions.open({ openingCash: 50 });
    await sell();
    await sell();
    await sessions.close(first.id, { countedFloat: 50 });
    // Closed before totals were stored: it must not count as minus its opening cash.
    await prisma.posSession.create({ data: { status: 'CLOSED', openingCash: 30, closedAt: new Date(), openedAt: new Date(2026, 0, 1) } });
    const open = await sessions.open({ openingCash: 5 });
    await sell();

    const list = (await sessions.list({ page: 1, perPage: 10 })) as unknown as {
      data: { id: string; cashPayments: number }[];
      summary: unknown;
      meta: { total: number };
    };

    expect(list.summary).toEqual({ totalCashCollected: 30, openSessionsCount: 1 });
    expect(list.meta.total).toBe(3);
    expect(list.data.find((s) => s.id === first.id)?.cashPayments).toBe(20);
    expect(list.data.find((s) => s.id === open.id)?.cashPayments).toBe(10);
  });
});
