import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProfessorService } from './professor.service';

type AggregateArgs = { where: { isPaid: boolean; startAt?: { lt?: Date } } };

describe('ProfessorService.getProfessorDetail balance', () => {
  beforeEach(() => {
    // 7 December 2026, 14:00 in Tunis.
    jest.useFakeTimers({ now: new Date('2026-12-07T13:00:00.000Z') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function whereOf(isPaid: boolean) {
    const aggregate = jest.fn(async (_args: AggregateArgs) => ({ _sum: { price: 10 }, _count: 1 }));
    const prisma = {
      professor: { findFirst: jest.fn(async () => ({ id: 'p1' })) },
      reservation: { aggregate },
      user: { findUnique: jest.fn(async () => null) },
    };
    const service = new ProfessorService(prisma as unknown as PrismaService);
    await service.getProfessorDetail('p1');
    return aggregate.mock.calls.map((call) => call[0]).find((args) => args.where.isPaid === isPaid)!.where;
  }

  it('counts unpaid bookings only up to the end of today, not upcoming ones', async () => {
    const where = await whereOf(false);
    // Tunis midnight at the end of 7 December.
    expect(where.startAt?.lt?.toISOString()).toBe('2026-12-07T23:00:00.000Z');
  });

  it('keeps every paid booking in the paid total, even one paid in advance', async () => {
    expect((await whereOf(true)).startAt).toBeUndefined();
  });
});
