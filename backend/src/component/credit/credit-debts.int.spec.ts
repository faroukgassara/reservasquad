import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreditService } from './credit.service';

/**
 * What clients owe, added up by the database. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('client debts', () => {
  let prisma: PrismaService;
  let service: CreditService;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    service = new CreditService(prisma, {} as never, { get: () => undefined } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "CreditClient","Credit","CreditPayment" CASCADE');
    const gone = { deletedAt: new Date() };
    const date = new Date('2026-01-05');
    const add = async (firstName: string, credits: [number, number[], object?][], extra: object = {}) => {
      const { id } = await prisma.creditClient.create({ data: { firstName, lastName: 'Test', ...extra } });
      for (const [amount, payments, more] of credits) {
        const credit = await prisma.credit.create({ data: { clientId: id, date, amount, ...more } });
        for (const paid of payments) await prisma.creditPayment.create({ data: { creditId: credit.id, date, amount: paid } });
        // A removed payment no longer counts.
        await prisma.creditPayment.create({ data: { creditId: credit.id, date, amount: 1, ...gone } });
      }
    };
    await add('Ali', [[10.1, [0.1, 0.2]], [5, []], [100, [], gone]]);
    await add('Bilel', [[20, [12, 8]]]);
    await add('Chiraz', []);
    await add('Dorra', [[3.005, [1]]]);
    await add('Gone', [[500, []]], gone);
  });

  const names = async (filter?: string, orderBy: Record<string, unknown>[] = []) => {
    const page = await service.listClients({ page: 1, perPage: 10 } as never, orderBy, undefined, filter);
    return page.data.map((client) => [(client as unknown as { firstName: string }).firstName, client.remaining]);
  };

  it('sums every debt, without removed clients, credits and payments', async () => {
    expect(await service.getSummary()).toEqual({
      totalCredit: 38.105,
      totalPaid: 21.3,
      remaining: 16.805,
      clientsWithBalance: 2,
    });
  });

  it('finds who owes and who does not', async () => {
    const byName = [{ name: 'asc' }];
    expect(await names('with_balance', byName)).toEqual([['Ali', 14.8], ['Dorra', 2.005]]);
    expect(await names('settled', byName)).toEqual([['Bilel', 0], ['Chiraz', 0]]);
  });

  it('orders by debt, then by name', async () => {
    expect((await names(undefined, [{ remaining: 'desc' }])).map(([name]) => name)).toEqual(['Ali', 'Dorra', 'Bilel', 'Chiraz']);
    expect((await names(undefined, [{ remaining: 'asc' }])).map(([name]) => name)).toEqual(['Bilel', 'Chiraz', 'Dorra', 'Ali']);
  });
});
