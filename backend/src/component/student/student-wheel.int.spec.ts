import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'src/prisma/prisma.service';
import { StudentWheelService } from './student-wheel.service';
import type { WheelSlice } from './student-wheel.rules';

/**
 * Spinning the wheel against a real database. Throwaway local database only
 * (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('student wheel', () => {
  let prisma: PrismaService;
  let wheel: StudentWheelService;
  const notified: unknown[] = [];
  let userId: string;
  let clientId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    wheel = new StudentWheelService(prisma, {
      notifyStaff: async (n: unknown) => void notified.push(n),
    } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    notified.length = 0;
    await prisma.studentWheelSpin.deleteMany();
    await prisma.wheelSettings.deleteMany();
    const client = await prisma.creditClient.create({
      data: { firstName: 'Wheel', lastName: 'Test', pointsBalance: 2 },
    });
    clientId = client.id;
    const user = await prisma.user.create({
      data: {
        firstName: 'Wheel',
        lastName: 'Test',
        email: `${randomUUID()}@wheel.test`,
        password: 'x',
        imageUrl: '',
        role: 'STUDENT',
        status: 'ACTIVE',
        creditClient: { connect: { id: client.id } },
      },
    });
    userId = user.id;
  });

  const configure = (slices: WheelSlice[], freeSpins = 3) =>
    wheel.updateSettings({ enabled: true, freeSpins, spinCost: 1, slices });

  /** A wheel that always lands on `prize` (the other slice is at 0%). */
  const always = (prize: Omit<WheelSlice, 'percent' | 'key' | 'label'>, freeSpins = 3) =>
    configure(
      [
        { key: 'win', label: 'Win', percent: 100, ...prize },
        { key: 'lose', label: 'Lose', kind: 'nothing', percent: 0 },
      ],
      freeSpins,
    );

  const balance = async () =>
    Number((await prisma.creditClient.findUniqueOrThrow({ where: { id: clientId } })).pointsBalance);

  const product = (stockQty: number) =>
    prisma.posProduct.create({
      data: { name: `Coffee ${randomUUID()}`, price: 1.5, type: 'STOCKABLE', stockQty },
    });

  it('gives 3 free spins, then asks for 1 point each, until the points run out', async () => {
    await always({ kind: 'nothing' });
    for (let i = 0; i < 3; i += 1) expect((await wheel.spin(userId, false)).paid).toBe(false);

    const state = await wheel.getState(userId);
    expect(state.freeSpinsLeft).toBe(0);
    expect(state.nextFreeAt).not.toBeNull();
    await expect(wheel.spin(userId, false)).rejects.toThrow('No free spins left');

    expect((await wheel.spin(userId, true)).state.balance).toBe(1);
    expect((await wheel.spin(userId, true)).state.balance).toBe(0);
    await expect(wheel.spin(userId, true)).rejects.toThrow('Insufficient points');
    // The refused spin left no trace.
    expect(await prisma.studentWheelSpin.count({ where: { clientId } })).toBe(5);
  });

  it('adds won points and writes both movements to the history', async () => {
    await always({ kind: 'points', points: 5 }, 0);
    await wheel.spin(userId, true);

    expect(await balance()).toBe(6);
    const rows = await prisma.studentPointLedger.findMany({ where: { clientId }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => [r.reason, Number(r.delta), Number(r.balanceAfter)])).toEqual([
      ['WHEEL_SPIN', -1, 1],
      ['WHEEL_PRIZE', 5, 6],
    ]);
  });

  it('turns a won product into an order for staff, then into nothing once sold out', async () => {
    const coffee = await product(1);
    await always({ kind: 'buvette', productId: coffee.id });

    expect((await wheel.spin(userId, false)).sliceKey).toBe('win');
    const order = await prisma.saleOrder.findFirstOrThrow({ where: { clientId } });
    expect(order.note).toBe('ESPACE_WHEEL_REWARD');
    expect(Number(order.amountPaid)).toBe(Number(order.total));
    expect(notified).toHaveLength(1);

    expect((await wheel.spin(userId, false)).sliceKey).toBe('lose');
    expect(await prisma.saleOrder.count({ where: { clientId } })).toBe(1);
  });

  it('never lets simultaneous taps use more than the free spins', async () => {
    await always({ kind: 'nothing' }, 1);
    const results = await Promise.allSettled([1, 2, 3].map(() => wheel.spin(userId, false)));

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('keeps the chances away from the student and refuses a broken live wheel', async () => {
    await always({ kind: 'nothing' });
    expect((await wheel.getState(userId)).slices[0]).toEqual({ key: 'win', label: 'Win', kind: 'nothing' });
    await expect(configure([{ key: 'a', label: 'A', kind: 'nothing', percent: 100 }])).rejects.toThrow();
  });
});
