import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { DailyIncomeService } from './daily-income.service';

/** What the till already wrote for a day, before somebody types it again. Throwaway local database only. */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const NOW = new Date('2026-12-23T10:00:00Z');

suite('the income of a day the till already sent', () => {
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
    await prisma.$executeRawUnsafe('TRUNCATE "DailyIncome","PosPayment","PosOrderLine","PosOrder","PosSession" RESTART IDENTITY CASCADE');
    await sync(true);
  });

  const sync = (syncDailyIncome: boolean) =>
    prisma.posSettings.upsert({ where: { id: 'default' }, create: { id: 'default', syncDailyIncome }, update: { syncDailyIncome } });
  /** Times are UTC, one hour behind Tunis. */
  const till = (openedAt: string, closedAt: string | null, sent?: number, more: object = {}) =>
    prisma.posSession.create({
      data: {
        openingCash: 0,
        openedAt: new Date(openedAt),
        closedAt: closedAt && new Date(closedAt),
        status: closedAt ? 'CLOSED' : 'OPEN',
        dailyIncome: sent === undefined || !closedAt ? undefined : { create: { date: new Date(closedAt.slice(0, 10)), totalIncome: sent, savings: 0, ...more } },
      },
    });
  const sale = (sessionId: string, method: 'CASH' | 'CLIENT_ACCOUNT') =>
    prisma.posOrder.create({ data: { sessionId, total: 5, amountPaid: 5, payments: { create: [{ method, amount: 5 }] } } });
  const on = (day: string) => service.tillOn(day, NOW);

  it('says what the till sent, on every day it was open', async () => {
    await till('2026-12-09T07:00:00Z', '2026-12-11T22:30:00Z', 320.5);
    const sent = [{ number: 1, from: '2026-12-09', to: '2026-12-11', amount: 320.5 }];
    expect(await on('2026-12-09')).toEqual(sent);
    expect(await on('2026-12-10')).toEqual(sent);
    expect(await on('2026-12-11')).toEqual(sent);
    expect(await on('2026-12-08')).toEqual([]);
    expect(await on('2026-12-12')).toEqual([]);
  });

  it('goes by the day in Tunis when the till closes after midnight', async () => {
    await till('2026-12-14T07:00:00Z', '2026-12-14T23:20:00Z', 90);
    expect(await on('2026-12-15')).toEqual([{ number: 1, from: '2026-12-14', to: '2026-12-15', amount: 90 }]);
  });

  it('forgets a till that sent nothing, or whose income was deleted', async () => {
    await till('2026-12-14T07:00:00Z', '2026-12-14T20:00:00Z');
    await till('2026-12-15T07:00:00Z', '2026-12-15T20:00:00Z', 90, { deletedAt: NOW });
    expect(await on('2026-12-14')).toEqual([]);
    expect(await on('2026-12-15')).toEqual([]);
  });

  it('announces what an open till will send, once it has taken money', async () => {
    const { id } = await till('2026-12-20T07:00:00Z', null);
    expect(await on('2026-12-21')).toEqual([]);
    await sale(id, 'CLIENT_ACCOUNT');
    expect(await on('2026-12-21')).toEqual([]);
    await sale(id, 'CASH');
    expect(await on('2026-12-21')).toEqual([{ number: 1, from: '2026-12-20', to: null, amount: null }]);
    expect(await on('2026-12-19')).toEqual([]);
    expect(await on('2026-12-24')).toEqual([]);
    await sync(false);
    expect(await on('2026-12-21')).toEqual([]);
  });

  it('refuses a date that is not one', async () => {
    await expect(on('soon')).rejects.toThrow('Invalid date');
  });
});
