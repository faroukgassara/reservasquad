import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { DailyIncomeService } from './daily-income.service';

/** Correcting the income of a day after the percentages changed. Throwaway local database only (it empties tables). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('correcting the income of an old day', () => {
  let prisma: PrismaService;
  let service: DailyIncomeService;
  let id: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    service = new DailyIncomeService(prisma, { log: async () => undefined } as never);
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  const percentages = (chargesPercentage: number, savingsPercentage: number) =>
    service.updateSettings({ chargesPercentage, savingsPercentage, benefitsPercentage: 20, savingsForChargesPercentage: 10 });
  const shares = async () => {
    const day = await prisma.dailyIncome.findUniqueOrThrow({ where: { id } });
    return [day.savings, day.benefits, day.savingsForCharges].map(Number);
  };

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "DailyIncome" CASCADE');
    await percentages(45, 25);
    ({ id } = await service.createDailyIncome({ date: '2026-11-03', totalIncome: 100 }));
    await percentages(30, 40);
  });

  it('keeps its shares when the amount does not change', async () => {
    await service.updateDailyIncome(id, { notes: 'Holiday' });
    expect(await shares()).toEqual([25, 20, 10]);

    // What the form sends when only the date is corrected.
    await service.updateDailyIncome(id, { date: '2026-11-04', totalIncome: 100 });
    expect(await shares()).toEqual([25, 20, 10]);
  });

  it('shares the money again when the amount changes', async () => {
    await service.updateDailyIncome(id, { totalIncome: 200 });
    expect(await shares()).toEqual([80, 40, 20]);
  });
});
