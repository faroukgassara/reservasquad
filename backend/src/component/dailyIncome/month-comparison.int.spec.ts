import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { DailyIncomeService } from './daily-income.service';

/** The month beside the same days of an earlier one. Throwaway local database only (it empties a table). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

/** Wednesday 23 December 2026, 11:00 in Tunis. */
const NOW = new Date('2026-12-23T10:00:00Z');

suite('the income of the month beside an earlier one', () => {
  let prisma: PrismaService;
  let service: DailyIncomeService;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    service = new DailyIncomeService(prisma, { log: async () => undefined } as never);
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "DailyIncome" CASCADE');
  });

  const income = (date: string, totalIncome: number, more: object = {}) =>
    prisma.dailyIncome.create({ data: { date: new Date(`${date}T00:00:00Z`), totalIncome, savings: 0, ...more } });
  const month = () => service.compareMonth(NOW);

  it('has nothing to say before the first income of the month', async () => {
    await income('2026-11-05', 200);
    await income('2026-12-27', 900); // written in advance
    expect(await month()).toBeNull();
  });

  it('compares with the same days last year, or with the month before', async () => {
    await income('2026-12-03', 100);
    await income('2026-12-20', 50.125);
    await income('2026-12-27', 900); // written in advance
    await income('2026-12-10', 70, { deletedAt: NOW });
    expect(await month()).toEqual({ until: '2026-12-20', income: 150.125, before: null });
    await income('2026-11-05', 200);
    await income('2026-11-21', 400); // after the 20th: not compared
    expect((await month())?.before).toEqual({ from: '2026-11-01', until: '2026-11-20', income: 200 });
    await income('2025-12-20', 120);
    expect((await month())?.before).toEqual({ from: '2025-12-01', until: '2025-12-20', income: 120 });
  });
});
