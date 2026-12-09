import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosSubscriptionService } from './pos-subscription.service';
import { addDays, todayDateOnly } from './pos.utils';

/**
 * The till's "memberships in progress" list. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('current memberships list', () => {
  let prisma: PrismaService;
  let service: PosSubscriptionService;
  let clientId: string;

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
    clientId = (await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } })).id;
  });

  const membership = (productName: string, startsIn: number, endsIn: number, extra: object = {}) =>
    prisma.subscription.create({
      data: {
        clientId,
        productName,
        status: 'ACTIVE',
        duration: 1,
        unit: 'MONTH',
        startDate: addDays(todayDateOnly(), startsIn),
        endDate: addDays(todayDateOnly(), endsIn),
        unitPrice: 1,
        subtotal: 1,
        taxAmount: 0,
        total: 1,
        ...extra,
      },
    });

  it('lists what is running today, the first to end first', async () => {
    await membership('ends later', -5, 20);
    const soon = await membership('ends today', -30, 0);
    await membership('ended', -40, -1);
    await membership('not started', 1, 31, { renewedFromId: soon.id });
    await membership('day pass', 0, 0, { duration: 1, unit: 'DAY' });
    await membership('cancelled', -5, 3, { status: 'CANCELLED' });
    await membership('deleted', -5, 3, { deletedAt: new Date() });

    const result = (await service.list({ current: 'true' }, { page: 1, perPage: 10 })) as {
      data: { productName: string; renewal: { status: string } | null }[];
    };

    expect(result.data.map((row) => row.productName)).toEqual(['ends today', 'ends later']);
    expect(result.data[0].renewal).toEqual({ status: 'ACTIVE' });
    expect(result.data[1].renewal).toBeNull();
  });

  it('lists what has ended, the latest to end first', async () => {
    await membership('ended long ago', -60, -20);
    await membership('ended yesterday', -31, -1);
    await membership('still running', -5, 0);
    await membership('day pass', -2, -2, { duration: 1, unit: 'DAY' });
    await membership('cancelled', -40, -3, { status: 'CANCELLED' });
    await membership('deleted', -40, -3, { deletedAt: new Date() });

    const result = (await service.list({ ended: 'true' }, { page: 1, perPage: 5 })) as {
      data: { productName: string }[];
    };

    expect(result.data.map((row) => row.productName)).toEqual(['ended yesterday', 'ended long ago']);
  });
});
