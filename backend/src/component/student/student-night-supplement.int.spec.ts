import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosOrderService } from '../pos/pos-order.service';
import { PosSubscriptionService } from '../pos/pos-subscription.service';
import { StudentAdminService } from './student-admin.service';
import { StudentPointsService } from './student-points.service';
import { StudentPresenceService } from './student-presence.service';
import { StudentService } from './student.service';

/**
 * Staying after 15:00 with a Demi-journée (JOUR). Throwaway local database only:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const TODAY = new Date('2026-12-15T00:00:00.000Z');
/** Tunis is UTC+1. */
const at = (hour: number) => jest.setSystemTime(new Date(`2026-12-15T${String(hour - 1).padStart(2, '0')}:30:00.000Z`));
const atUtc = (time: string) => jest.setSystemTime(new Date(`2026-12-15T${time}Z`));

suite('the night supplement', () => {
  let prisma: PrismaService;
  let students: StudentService;
  let till: PosSubscriptionService;
  let orders: PosOrderService;
  let presence: StudentPresenceService;
  let admin: StudentAdminService;
  let supplement: string;

  const pass = (productName: string, number: number, endDate = TODAY) =>
    prisma.subscription.create({
      data: {
        cardToken: randomUUID(),
        number, productName, endDate, startDate: TODAY, clientId: 'client-ali', status: 'ACTIVE', duration: 1, unit: 'DAY',
        unitPrice: 5, subtotal: 5, taxAmount: 0, total: 5, amountPaid: 5, note: 'ESPACE_ENTER', createdAt: new Date('2026-12-15T08:00:00Z'),
      },
    });
  const ask = () => students.applyPass('ali', { productId: supplement });
  const pay = (id: string) =>
    orders.create({
      creditClientId: 'client-ali',
      lines: [{ subscriptionId: id, quantity: 1, unitPrice: 3 }],
      payments: [{ method: 'CASH', amount: 3 }],
    } as never);

  beforeAll(async () => {
    // Only the clock is faked: the database driver needs its real timers.
    jest.useFakeTimers({
      doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'],
    });
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const unused = {} as never;
    const config = { get: () => ({}) } as never;
    const calendar = { closedOn: async () => ({ closed: false, note: null }) } as never;
    const notify = { notifyStaff: async () => undefined } as never;
    students = new StudentService(prisma, new StudentPointsService(prisma), notify, unused, unused, config, calendar);
    orders = new PosOrderService(prisma, { log: async () => undefined } as never, new StudentPointsService(prisma), {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
    presence = new StudentPresenceService(prisma, notify, { getPublicKey: () => null, notifyClient: () => undefined } as never);
    till = new PosSubscriptionService(prisma, unused, unused, unused, config, presence, unused, notify);
    admin = new StudentAdminService(prisma, unused);
  });

  afterAll(async () => {
    jest.useRealTimers();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    at(16);
    await prisma.$executeRawUnsafe('TRUNCATE "Subscription","User","CreditClient","PosProduct","PosSession" CASCADE');
    await prisma.creditClient.create({ data: { id: 'client-ali', firstName: 'Ali', lastName: 'Test' } });
    await prisma.user.create({
      data: {
        id: 'ali', firstName: 'Ali', lastName: 'Test', email: 'ali@x.test', password: 'x', imageUrl: '',
        status: 'ACTIVE', role: 'STUDENT', creditClientId: 'client-ali',
      },
    });
    await prisma.posSession.create({ data: { openedById: 'ali', openingCash: 0 } });
    const product = await prisma.posProduct.create({ data: { name: 'Supplément nuit', price: 3, visibleToClients: true } });
    supplement = product.id;
  });

  it('is offered from 15:00 to a Demi-journée (JOUR) only', async () => {
    const offered = async () => (await students.enter('ali')).nightSupplement.pass?.name ?? null;
    expect(await offered()).toBeNull();
    await expect(ask()).rejects.toThrow('not available');

    await pass('Abonnement Demi-Journée (JOUR)', 1);
    expect(await offered()).toBe('Supplément nuit');
    at(14);
    expect(await offered()).toBeNull();
    await expect(ask()).rejects.toThrow('already have an active');
    at(16);
    await pass('Abonnement Journée Complet', 2);
    expect(await offered()).toBeNull();
    expect(await students.enter('ali')).toMatchObject({ morningEnded: false, subscription: { productName: 'Abonnement Journée Complet' } });
  });

  it('is not offered when the product is hidden from students', async () => {
    await pass('Abonnement Demi-Journée (JOUR)', 1);
    await prisma.posProduct.update({ where: { id: supplement }, data: { visibleToClients: false } });
    expect((await students.enter('ali')).nightSupplement.pass).toBeNull();
    await expect(ask()).rejects.toThrow('ended at 15:00');
  });

  it('goes to the till like a pass, once, and can be cancelled before the scan', async () => {
    await pass('Abonnement Demi-Journée (JOUR)', 1);
    const first = await ask();
    expect(first).toMatchObject({ total: 3, startDate: TODAY, endDate: TODAY });
    await expect(ask()).rejects.toThrow('already applied');
    expect((await students.enter('ali')).todayApplication).toMatchObject({ id: first.subscriptionId, isNightSupplement: true });
    await students.cancelPassRequest('ali', first.subscriptionId);

    const second = await ask();
    await expect(till.claimPassQr(second.claimQrPayload)).resolves.toMatchObject({ total: 3, label: 'Supplément nuit' });
    await pay(second.subscriptionId);
    expect(await students.enter('ali')).toMatchObject({
      subscription: { id: second.subscriptionId, productName: 'Supplément nuit', closesAt: null },
      morningEnded: false,
      todayApplication: null,
      nightSupplement: { paid: true, pass: null },
    });
    await expect(ask()).rejects.toThrow('already have an active');
  });

  it('stops the morning pass at 15:00 sharp, everywhere', async () => {
    const { cardToken } = await pass('Abonnement Demi-Journée (JOUR)', 1);
    const reads = async () => ({
      home: (await students.me('ali')).subscription?.isActive,
      ended: (await students.me('ali')).morningEnded,
      card: (await till.getCard(cardToken)).state,
      scan: await till.checkInByCardScan(cardToken).then(() => 'ok', (error: Error) => error.message),
      staff: (await admin.getById('ali')).subscription?.name ?? null,
      rewards: (await students.getRewards('ali')).canRedeemPass,
    });
    const open = { home: true, ended: false, card: 'VALID', scan: 'ok', staff: 'Abonnement Demi-Journée (JOUR)', rewards: false };

    atUtc('06:59:59.999');
    expect(await reads()).toMatchObject({ card: 'UPCOMING', scan: 'This JOUR pass starts at 08:00' });
    atUtc('07:00:00.000');
    expect(await reads()).toEqual(open);
    atUtc('13:59:59.999');
    expect(await reads()).toEqual(open);
    expect((await students.me('ali')).subscription?.closesAt).toBe('2026-12-15T14:00:00.000Z');

    atUtc('14:00:00.000');
    expect(await reads()).toEqual({ home: false, ended: true, card: 'EXPIRED', scan: 'This JOUR pass ended at 15:00', staff: null, rewards: false });
    expect(await students.enter('ali')).toMatchObject({
      subscription: null, morningEnded: true, canApply: false, passes: [], todayApplication: null,
      nightSupplement: { paid: false, pass: { name: 'Supplément nuit', hours: '15:00–00:00' } },
    });
    // The payment itself is untouched.
    expect(await prisma.subscription.findFirstOrThrow()).toMatchObject({ status: 'ACTIVE', deletedAt: null });

    // Once the supplement is paid, either card lets them in.
    const asked = await ask();
    await pay(asked.subscriptionId);
    await expect(till.checkInByCardScan(cardToken)).resolves.toMatchObject({ productName: 'Supplément nuit' });
    expect(await reads()).toMatchObject({ home: true, ended: false, staff: 'Supplément nuit' });

    // After midnight in Tunis nothing is left, though it is still the 15th in UTC.
    atUtc('23:00:00.000');
    expect(await reads()).toMatchObject({ home: false, ended: false, scan: 'This membership has expired' });
  });

  it('offers the night pass from 14:00, next to the morning one for an hour', async () => {
    await prisma.posProduct.createMany({
      data: ['Abonnement Demi-Journée (JOUR)', 'Abonnement Demi-Journée (Nuit)', 'Abonnement Journée Complet'].map((name, i) => ({
        name, price: 5 + i, visibleToClients: true,
      })),
    });
    const offered = async () => (await students.enter('ali')).passes.map((p) => p.name.replace('Abonnement ', ''));
    atUtc('12:59:59.999');
    expect(await offered()).toEqual(['Demi-Journée (JOUR)', 'Journée Complet']);
    atUtc('13:00:00.000');
    expect(await offered()).toEqual(['Demi-Journée (JOUR)', 'Demi-Journée (Nuit)', 'Journée Complet']);
    atUtc('14:00:00.000');
    expect(await offered()).toEqual(['Demi-Journée (Nuit)', 'Journée Complet']);

    const night = await prisma.posProduct.findFirstOrThrow({ where: { name: { contains: '(Nuit)' } } });
    const apply = () => students.applyPass('ali', { productId: night.id });
    atUtc('12:59:59.999');
    await expect(apply()).rejects.toThrow('only available 14:00–00:00');
    atUtc('13:00:00.000');
    await expect(apply()).resolves.toMatchObject({ total: 6 });
  });

  it('a morning request never scanned is void at 15:00 and does not block the night pass', async () => {
    await prisma.posProduct.createMany({
      data: ['Abonnement Demi-Journée (JOUR)', 'Abonnement Demi-Journée (Nuit)'].map((name) => ({ name, price: 5, visibleToClients: true })),
    });
    const id = async (part: string) => (await prisma.posProduct.findFirstOrThrow({ where: { name: { contains: part } } })).id;
    atUtc('13:50:00.000');
    const { claimQrPayload } = await students.applyPass('ali', { productId: await id('JOUR') });
    await expect(students.applyPass('ali', { productId: await id('(Nuit)') })).rejects.toThrow('already applied');

    atUtc('14:00:00.000');
    await expect(till.claimPassQr(claimQrPayload)).rejects.toThrow('ended at 15:00');
    expect(await students.enter('ali')).toMatchObject({ todayApplication: null, canApply: true, morningEnded: false });
    await expect(students.applyPass('ali', { productId: await id('(Nuit)') })).resolves.toBeDefined();
  });

  it('leaves every other pass running after 15:00', async () => {
    for (const [i, name] of ['Abonnement Demi-Journée (Nuit)', 'Abonnement Journée Complet'].entries()) {
      const { id, cardToken } = await pass(name, i + 1);
      expect((await students.me('ali')).subscription).toMatchObject({ productName: name, isActive: true, closesAt: null });
      await expect(till.checkInByCardScan(cardToken)).resolves.toMatchObject({ productName: name });
      await prisma.subscription.delete({ where: { id } });
    }
  });

  it('two taps at once make one request', async () => {
    await pass('Abonnement Demi-Journée (JOUR)', 1);
    const results = await Promise.allSettled([ask(), ask()]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });

  it('keeps the student in the centre after 15:00 once paid', async () => {
    const morning = await pass('Abonnement Demi-Journée (JOUR)', 1);
    await prisma.studentPresenceDay.create({
      data: { clientId: 'client-ali', day: TODAY, subscriptionId: morning.id, createdAt: new Date('2026-12-15T08:00:00Z') },
    });
    const asked = await ask();
    expect((await presence.listPresentToday()).counts).toMatchObject({ inCentre: 0, expectedToLeave: 1 });
    await pay(asked.subscriptionId);
    expect((await presence.listPresentToday()).counts).toMatchObject({ inCentre: 1, expectedToLeave: 0 });
  });
});
