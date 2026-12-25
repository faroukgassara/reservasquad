import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosOrderService } from '../pos/pos-order.service';
import { StudentAdminService } from './student-admin.service';
import { StudentPointsService } from './student-points.service';
import { tunisDayKey } from './tunis-time';

/**
 * Sorting and search of the admin "Student space" list. Throwaway local database only
 * (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('student space list', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let admin: StudentAdminService;
  let coffee: string;
  let ali: string; // credit client ids
  let bea: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    orders = new PosOrderService(prisma, { log: async () => undefined } as never, new StudentPointsService(prisma), {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
    admin = new StudentAdminService(prisma, { log: async () => undefined } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const student = async (firstName: string, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') => {
    const client = await prisma.creditClient.create({ data: { firstName, lastName: 'Test' } });
    await prisma.user.create({
      data: {
        firstName,
        lastName: 'Test',
        email: `${firstName.toLowerCase()}@list.test`,
        password: 'x',
        imageUrl: '',
        role: 'STUDENT',
        status,
        creditClientId: client.id,
      },
    });
    return client.id;
  };

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","Subscription","StudentPointLedger","StudentPresenceDay","PosProduct","CreditClient" CASCADE',
    );
    await prisma.user.deleteMany({ where: { email: { endsWith: '@list.test' } } });
    await prisma.posSession.create({ data: { openingCash: 0 } });
    coffee = (await prisma.posProduct.create({ data: { name: 'Coffee', price: 10 } })).id;
    ali = await student('Ali');
    bea = await student('Bea');
    await student('Cyr', 'INACTIVE');
  });

  const sell = (creditClientId: string, lines: object[], method: string, amount: number) =>
    orders.create({ creditClientId, lines, payments: [{ method, amount }] } as never) as Promise<any>;
  const coffees = (quantity: number) => [{ productId: coffee, unitPrice: 10, quantity }];
  const names = async (query: object) => (await admin.list(query)).data.map((row) => row.firstName);

  it('counts money paid at the till, net of refunds; a debt only once it is paid back', async () => {
    const sale = await sell(ali, coffees(3), 'CASH', 30);
    await orders.refund(sale.id, { method: 'CASH', lines: [{ lineId: sale.lines[0].id, quantity: 1 }] } as never);
    await sell(bea, coffees(5), 'CLIENT_ACCOUNT', 50);
    expect(await names({ sortBy: 'totalSpent', perPage: 1 })).toEqual(['Ali']);
    const debt = await prisma.credit.findFirstOrThrow({ where: { clientId: bea } });
    await sell(bea, [{ creditId: debt.id, unitPrice: 50, quantity: 1 }], 'CASH', 50);

    const { data } = await admin.list({ sortBy: 'totalSpent' });

    expect(data.map((row) => [row.firstName, row.totalSpent, row.monthlySpent])).toEqual([
      ['Bea', 50, 50],
      ['Ali', 20, 20],
      ['Cyr', 0, 0],
    ]);
  });

  it('sorts by visits and by points, across pages', async () => {
    await prisma.studentPresenceDay.createMany({
      data: [
        { clientId: ali, day: new Date('2026-01-05') },
        { clientId: ali, day: new Date('2026-01-06') },
        { clientId: bea, day: new Date('2026-01-05') },
      ],
    });
    await prisma.creditClient.update({ where: { id: bea }, data: { pointsBalance: 12 } });

    expect(await names({ sortBy: 'visits' })).toEqual(['Ali', 'Bea', 'Cyr']);
    const second = await admin.list({ sortBy: 'points', perPage: 1, page: 2 });
    expect(second.meta.total).toBe(3);
    expect(second.data).toHaveLength(1);
    expect(await names({ sortBy: 'points', perPage: 1 })).toEqual(['Bea']);
    expect(await names({ sortBy: 'firstName', sortOrder: 'asc' })).toEqual(['Ali', 'Bea', 'Cyr']);
  });

  it('finds a student by first and last name typed together, in any order', async () => {
    expect(await names({ search: 'Ali Test' })).toEqual(['Ali']);
    expect(await names({ search: ' test  ali ' })).toEqual(['Ali']);
    expect(await names({ search: 'Ali Bea' })).toEqual([]);
  });

  it('counts the days of this month from the first to the last one', async () => {
    const [year, month] = tunisDayKey().split('-').map(Number);
    await prisma.studentPresenceDay.createMany({
      data: [
        { clientId: ali, day: new Date(Date.UTC(year, month - 1, 0)) }, // last day of the month before
        { clientId: bea, day: new Date(Date.UTC(year, month, 0)) }, // last day of this month
      ],
    });
    const daysThisMonth = async (creditClientId: string) => {
      const { id } = await prisma.user.findFirstOrThrow({ where: { creditClientId } });
      return (await admin.getById(id)).presenceThisMonth;
    };

    expect([await daysThisMonth(ali), await daysThisMonth(bea)]).toEqual([0, 1]);
  });
});
