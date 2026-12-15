import { describe, expect, it, jest, beforeEach, afterEach } from '@jest/globals';
import { StudentService } from './student.service';

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const MONTH = { id: 'p30', name: 'Abonnement 30 J', price: 60, subscriptionDuration: 30, subscriptionUnit: 'DAY', imageUrl: null };

const live = (id: string, start: string, end: string, duration = 30) => ({
  id,
  number: 1,
  status: 'ACTIVE',
  productId: 'p30',
  productName: 'Abonnement 30 J',
  duration,
  unit: 'DAY',
  startDate: day(start),
  endDate: day(end),
  cardToken: `card-${id}`,
});

/** `passes`: the student's active passes not ended yet. `requests`: today's pass requests. */
function setup(passes: any[], requests: any[] = [], product: any = MONTH) {
  const create = jest.fn(async ({ data }: any) => ({ id: 'new', number: 9, ...data }));
  const subscription = {
    findMany: jest.fn(async ({ where }: any) => (where.note ? requests : passes)),
    findFirst: jest.fn(async () => null),
    create,
  };
  const prisma: any = {
    subscription,
    posProduct: { findFirst: jest.fn(async () => product), findMany: jest.fn(async () => [product]) },
    $queryRaw: jest.fn(async () => [{ nextval: 1 }]),
    $executeRaw: jest.fn(async () => 0),
  };
  prisma.$transaction = jest.fn(async (run: any) => run(prisma));
  const service = new StudentService(
    prisma,
    { getProgramStartedAt: async () => day('2026-01-01') } as any,
    {} as any,
    {} as any,
    {} as any,
    { get: () => ({}) } as any,
    { closedOn: async () => ({ closed: false, note: null }) } as any,
  );
  jest.spyOn(service as any, 'resolveClient').mockResolvedValue({
    id: 'u1',
    firstName: 'Sana',
    lastName: 'B',
    creditClient: { id: 'c1', firstName: 'Sana', lastName: 'B', pointsBalance: 0 },
  } as never);
  jest.spyOn(service as any, 'monthlyPurchasePoints').mockResolvedValue([] as never);
  return { service, create };
}

describe('renewing a pass', () => {
  beforeEach(() => {
    // 10:00 in Tunis.
    jest.useFakeTimers({ now: new Date('2026-12-13T09:00:00.000Z'), doNotFake: ['nextTick', 'setImmediate'] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('home keeps the current pass and names the next one', async () => {
    const { service } = setup([live('next', '2026-12-18', '2027-01-16'), live('now', '2026-11-18', '2026-12-17')]);
    const me = await service.me('u1');
    expect(me.subscription).toMatchObject({ id: 'now', isActive: true });
    expect(me.nextPass).toMatchObject({ startDate: day('2026-12-18') });
    expect(me.canRenew).toBe(false);
  });

  it('a request starts the day after the current pass ends', async () => {
    const { service, create } = setup([live('now', '2026-11-18', '2026-12-17')]);
    await service.applyPass('u1', { productId: 'p30' } as any);
    expect(create.mock.calls[0][0].data).toMatchObject({
      status: 'DRAFT',
      startDate: day('2026-12-18'),
      endDate: day('2027-01-16'),
    });
  });

  it('enter offers the renewal with the same pass named', async () => {
    const { service } = setup([live('now', '2026-11-18', '2026-12-17')]);
    const state = await service.enter('u1');
    expect(state.canApply).toBe(true);
    expect(state.renewal).toEqual({ startDate: day('2026-12-18'), productId: 'p30' });
    expect(state.passes.map((pass: any) => pass.id)).toEqual(['p30']);
  });

  it('is refused before the last 7 days, and once the next pass is paid', async () => {
    const early = setup([live('now', '2026-12-01', '2026-12-30')]);
    await expect(early.service.applyPass('u1', { productId: 'p30' } as any)).rejects.toThrow('already have an active');
    const renewed = setup([live('now', '2026-11-18', '2026-12-17'), live('next', '2026-12-18', '2027-01-16')]);
    await expect(renewed.service.applyPass('u1', { productId: 'p30' } as any)).rejects.toThrow('next pass is already paid');
    expect(renewed.create).not.toHaveBeenCalled();
  });

  it('takes one request a day, but the pass bought today does not count as one', async () => {
    const asked = { id: 'r', productName: 'Abonnement 30 J', status: 'DRAFT', startDate: day('2026-12-18'), createdAt: new Date('2026-12-13T08:00:00Z'), note: 'ESPACE_ENTER' };
    const twice = setup([live('now', '2026-11-18', '2026-12-17')], [asked]);
    await expect(twice.service.applyPass('u1', { productId: 'p30' } as any)).rejects.toThrow('already applied');

    const bought = { ...asked, id: 'now', status: 'ACTIVE', startDate: day('2026-12-13') };
    const sameDay = setup([live('now', '2026-12-13', '2026-12-19', 7)], [bought]);
    await sameDay.service.applyPass('u1', { productId: 'p30' } as any);
    expect(sameDay.create).toHaveBeenCalledTimes(1);
  });

  it('a day pass cannot be a renewal', async () => {
    const dayPass = { ...MONTH, id: 'p1', name: 'Abonnement Journée Complet', subscriptionDuration: 1 };
    const { service } = setup([live('now', '2026-11-18', '2026-12-17')], [], dayPass);
    await expect(service.applyPass('u1', { productId: 'p1' } as any)).rejects.toThrow('not available');
  });

  it('without a pass today, refuses one that would run into the paid one to come', async () => {
    const { service } = setup([live('next', '2026-12-20', '2027-01-18')]);
    await expect(service.applyPass('u1', { productId: 'p30' } as any)).rejects.toThrow('next pass starts');
  });
});
