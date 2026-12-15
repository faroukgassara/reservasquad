import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosSubscriptionService } from './pos-subscription.service';
import { addDays, ESPACE_REWARD_NOTE, todayDateOnly } from './pos.utils';

/**
 * Membership analytics, added up by the database. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);

suite('membership analytics', () => {
  let prisma: PrismaService;
  let service: PosSubscriptionService;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const unused = {} as never;
    const config = { get: () => undefined } as never;
    service = new PosSubscriptionService(prisma, unused, unused, unused, config, unused, unused, unused);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "Subscription","CreditClient" CASCADE');
  });

  const client = (firstName: string) => prisma.creditClient.create({ data: { firstName, lastName: 'Test' } });
  const sell = (clientId: string, startDate: Date, total: number, extra: object = {}) =>
    prisma.subscription.create({
      data: {
        clientId,
        productName: 'Mois',
        status: 'ACTIVE',
        duration: 1,
        unit: 'MONTH',
        startDate,
        endDate: addDays(startDate, 30),
        unitPrice: total,
        subtotal: total,
        taxAmount: 0,
        total,
        amountPaid: total,
        ...extra,
      },
    });

  it('keeps both ends of the chosen period, their days included', async () => {
    const { id } = await client('Ali');
    for (const key of ['2026-01-31', '2026-02-01', '2026-02-28', '2026-03-01']) await sell(id, day(key), 10);
    const count = async (query: object) => (await service.analytics(query)).summary.totalSubscriptions;
    expect(await count({ startDate: '2026-02-01', endDate: '2026-02-28' })).toBe(2);
    expect(await count({ startDate: '2026-02-01' })).toBe(3);
    expect(await count({ endDate: '2026-02-28' })).toBe(3);
    expect(await count({})).toBe(4);
  });

  it('adds up the money without rewards, day passes and deleted ones', async () => {
    const { id } = await client('Ali');
    const first = await sell(id, day('2026-01-05'), 48.5, { amountPaid: 20 });
    await sell(id, day('2026-02-05'), 28.1, { renewedFromId: first.id, amountPaid: 50 });
    await sell(id, day('2026-02-06'), 99, { note: ESPACE_REWARD_NOTE });
    await sell(id, day('2026-02-07'), 10, { status: 'CANCELLED' });
    await sell(id, day('2026-02-08'), 5, { duration: 1, unit: 'DAY' });
    await sell(id, day('2026-02-09'), 5, { deletedAt: new Date() });
    const { summary, trends } = await service.analytics({});
    expect(summary).toMatchObject({
      totalSubscriptions: 4,
      cancelledSubscriptions: 1,
      renewalsCount: 1,
      renewalRate: 25,
      totalRevenue: 86.6,
      totalPaid: 58.1,
      averageValue: 28.867,
    });
    expect(trends).toEqual([
      { date: '2026-01', label: 'Jan 2026', newCount: 1, renewalsCount: 0, totalCount: 1, revenue: 48.5 },
      { date: '2026-02', label: 'Fév 2026', newCount: 2, renewalsCount: 1, totalCount: 3, revenue: 38.1 },
    ]);
    expect((await service.analytics({ interval: 'day' })).trends[0]).toMatchObject({ date: '2026-01-05', label: '05/01' });
  });

  it('ranks the ten best clients with their latest pass', async () => {
    for (let i = 1; i <= 12; i += 1) await sell((await client(`C${i}`)).id, day('2026-01-05'), i);
    const { id } = await client('Best');
    await sell(id, todayDateOnly(), 50, { productName: 'Now' });
    await sell(id, day('2025-01-05'), 50, { productName: 'Before' });
    const { topSubscribers, planBreakdown } = await service.analytics({});
    expect(topSubscribers).toHaveLength(10);
    expect(topSubscribers[0]).toMatchObject({
      clientName: 'Best Test',
      subscriptionsCount: 2,
      activeCount: 1,
      totalSpent: 100,
      latestPlanName: 'Now',
      latestStatus: 'ACTIVE',
      latestEndDate: addDays(todayDateOnly(), 30).toISOString().slice(0, 10),
    });
    expect(planBreakdown.map((plan) => [plan.productName, plan.revenue])).toEqual([
      ['Mois', 78],
      // Same money: the one sold first.
      ['Before', 50],
      ['Now', 50],
    ]);
  });
});
