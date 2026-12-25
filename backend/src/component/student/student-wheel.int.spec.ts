import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'src/prisma/prisma.service';
import { PushService } from '../push/push.service';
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
  const pushed: { title: string; url?: string; inboxType?: string }[] = [];
  let userId: string;
  let clientId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    wheel = new StudentWheelService(
      prisma,
      { notifyStaff: async (n: unknown) => void notified.push(n) } as never,
      { notifyAllStudents: async (p: (typeof pushed)[number]) => void pushed.push(p) } as never,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    notified.length = 0;
    pushed.length = 0;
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

  const TWO: WheelSlice[] = [
    { key: 'a', label: 'Deux points', kind: 'points', points: 2, percent: 50 },
    { key: 'b', label: 'Rien', kind: 'nothing', percent: 50 },
  ];

  describe('telling the students', () => {
    it('announces a wheel that was just opened', async () => {
      await configure(TWO);

      expect(pushed).toEqual([
        expect.objectContaining({
          title: '🎡 La roue de la chance est là !',
          url: '/espace/wheel',
          inboxType: 'STUDENT_ANNOUNCEMENT',
        }),
      ]);
    });

    it('announces each change of a live wheel', async () => {
      await configure(TWO);
      pushed.length = 0;

      await configure([{ ...TWO[0], label: 'Trois points', points: 3 }, TWO[1]]);
      await configure([{ ...TWO[0], label: 'Trois points', points: 3 }, TWO[1]], 5);
      await wheel.updateSettings({ enabled: true, freeSpins: 5, spinCost: 2, slices: [{ ...TWO[0], label: 'Trois points', points: 3 }, TWO[1]] });

      expect(pushed.map((p) => p.title)).toEqual(Array(3).fill('🎡 La roue a changé !'));
    });

    it('says nothing when nothing changed, or while the wheel is off', async () => {
      await wheel.updateSettings({ enabled: false, freeSpins: 3, spinCost: 1, slices: TWO });
      await wheel.updateSettings({ enabled: false, freeSpins: 4, spinCost: 1, slices: TWO });
      expect(pushed).toEqual([]);

      await configure(TWO);
      pushed.length = 0;
      await configure(TWO);
      await wheel.updateSettings({ enabled: false, freeSpins: 3, spinCost: 1, slices: TWO });

      expect(pushed).toEqual([]);
    });

    it('reaches every active student, in their inbox too', async () => {
      const gone = await prisma.user.create({
        data: { firstName: 'Gone', lastName: 'Test', email: `${randomUUID()}@wheel.test`, password: 'x', imageUrl: '', role: 'STUDENT', status: 'ACTIVE', deletedAt: new Date() },
      });
      const push = new PushService(prisma, { get: () => ({}) } as never, { emitToUser: () => undefined } as never);
      const tag = randomUUID();

      await push.notifyAllStudents({ title: 'Roue', body: 'Nouvelle', tag, inboxType: 'STUDENT_ANNOUNCEMENT' });

      const rows = await prisma.notification.findMany({ where: { data: { path: ['tag'], equals: tag } } });
      const students = await prisma.user.count({ where: { role: 'STUDENT', status: 'ACTIVE', deletedAt: null, creditClient: { is: { deletedAt: null } } } });
      expect(rows.map((row) => row.userId)).toContain(userId);
      expect(rows.map((row) => row.userId)).not.toContain(gone.id);
      expect(rows).toHaveLength(students);
    });
  });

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

  it('finds the spins of a student by their full name, whole words only', async () => {
    await always({ kind: 'nothing' });
    await wheel.spin(userId, false);
    const found = async (search: string) =>
      (await wheel.history({ page: 1, perPage: 10 } as never, { search })).meta.total;

    expect(await found('Wheel Test')).toBe(1);
    expect(await found('test wheel')).toBe(1);
    expect(await found('Tess')).toBe(0);
  });

  it('puts a spin made at 0:30 in the day that just began', async () => {
    const spunAt = (label: string, createdAt: string) =>
      prisma.studentWheelSpin.create({ data: { clientId, sliceKey: 'win', label, prizeKind: 'nothing', createdAt } });
    await spunAt('23 December, 0:30', '2026-12-23T00:30:00+01:00');
    await spunAt('23 December, 23:30', '2026-12-23T23:30:00+01:00');
    await spunAt('24 December, 0:30', '2026-12-24T00:30:00+01:00');
    const spins = async (days: { dateFrom?: string; dateTo?: string }) =>
      (await wheel.history({ page: 1, perPage: 10 } as never, days)).data.map((spin) => spin.label);

    expect(await spins({ dateTo: '2026-12-22' })).toEqual([]);
    expect(await spins({ dateFrom: '2026-12-23', dateTo: '2026-12-23' })).toEqual(['23 December, 23:30', '23 December, 0:30']);
    expect(await spins({ dateFrom: '2026-12-24' })).toEqual(['24 December, 0:30']);
  });

  it('keeps the chances away from the student and refuses a broken live wheel', async () => {
    await always({ kind: 'nothing' });
    expect((await wheel.getState(userId)).slices[0]).toEqual({ key: 'win', label: 'Win', kind: 'nothing' });
    await expect(configure([{ key: 'a', label: 'A', kind: 'nothing', percent: 100 }])).rejects.toThrow();
  });
});
