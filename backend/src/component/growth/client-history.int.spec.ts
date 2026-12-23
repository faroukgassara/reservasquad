import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CreditService } from 'src/component/credit/credit.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { clientHistory } from './client-history';

/** What a client's page says first. Throwaway local database only (it empties tables). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const NOW = new Date('2026-12-22T10:00:00Z');
const day = (offset: number) => new Date(Date.UTC(2026, 11, 22 + offset));

suite('the history of a client', () => {
  let prisma: PrismaService;
  let session: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "PosPayment","PosOrderLine","PosOrder","PosSession","Subscription","StudentPresenceDay","CreditClient" CASCADE',
    );
    session = (await prisma.posSession.create({ data: { openingCash: 0 } })).id;
  });

  const client = async (firstName = 'Sarra') =>
    (await prisma.creditClient.create({ data: { firstName, lastName: 'Test', phone: '20123456' } })).id;
  const pass = (clientId: string, start: number, end: number, paid = 28, more: object = {}) =>
    prisma.subscription.create({
      data: {
        clientId,
        productName: 'Abonnement 7 J',
        duration: 7,
        unit: 'DAY',
        startDate: day(start),
        endDate: day(end),
        unitPrice: paid,
        subtotal: paid,
        taxAmount: 0,
        total: paid,
        amountPaid: paid,
        createdAt: new Date(day(start).getTime() + 9 * 3600_000),
        ...more,
      },
    });
  const order = (clientId: string, at: Date, total: number, subscriptionId?: string) =>
    prisma.posOrder.create({
      data: {
        sessionId: session,
        creditClientId: clientId,
        total,
        amountPaid: total,
        createdAt: at,
        lines: { create: [{ productName: 'Express', quantity: 1, unitPrice: total, total, subscriptionId }] },
      },
    });

  it('adds what the client paid, once, from the first purchase to the last', async () => {
    const id = await client();
    const first = await pass(id, -60, -54);
    await order(id, first.createdAt, 28, first.id);
    await pass(id, -30, -24, 48);
    await order(id, new Date('2026-12-01T14:00:00Z'), 3.5);
    await order(await client('Somebody else'), new Date('2026-12-20T14:00:00Z'), 99);
    expect(await clientHistory(prisma, id, NOW)).toEqual({
      spent: 79.5,
      firstDay: '2026-10-23',
      lastDay: '2026-12-01',
      passUntil: '2026-11-28',
    });
  });

  it('has seen the client on a day scanned at the door, and leaves out a pass that was cancelled or not paid yet', async () => {
    const id = await client();
    await pass(id, -30, -24);
    await pass(id, -3, 3, 28, { status: 'CANCELLED' });
    await pass(id, 1, 8, 28, { status: 'DRAFT', amountPaid: 0 });
    await prisma.studentPresenceDay.create({ data: { clientId: id, day: day(-10) } });
    expect(await clientHistory(prisma, id, NOW)).toMatchObject({ spent: 28, lastDay: '2026-12-12', passUntil: '2026-11-28' });
  });

  it('knows nothing about somebody who never came', async () => {
    expect(await clientHistory(prisma, await client(), NOW)).toEqual({ spent: 0, firstDay: null, lastDay: null, passUntil: null });
  });

  it('comes with the page of the client', async () => {
    const id = await client();
    await pass(id, -30, -24);
    const credits = new CreditService(prisma, { log: async () => undefined } as never, { get: () => ({}) } as never);
    expect((await credits.getClientDetail(id)).history).toMatchObject({ spent: 28, passUntil: '2026-11-28' });
  });
});
