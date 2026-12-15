import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosSubscriptionService } from '../pos/pos-subscription.service';
import { StudentPointsService } from './student-points.service';
import { StudentService } from './student.service';

/**
 * A pass request the student cancels before the till scans it. Throwaway local database only:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('cancelling a pass request', () => {
  let prisma: PrismaService;
  let students: StudentService;
  let till: PosSubscriptionService;
  let productId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const unused = {} as never;
    const config = { get: () => ({}) } as never;
    const calendar = { closedOn: async () => ({ closed: false, note: null }) } as never;
    const notify = { notifyStaff: async () => undefined } as never;
    students = new StudentService(prisma, new StudentPointsService(prisma), notify, unused, unused, config, calendar);
    till = new PosSubscriptionService(prisma, unused, unused, unused, config, unused, unused, notify);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "Subscription","User","CreditClient","PosProduct" CASCADE');
    for (const id of ['ali', 'sana']) {
      await prisma.creditClient.create({ data: { id: `client-${id}`, firstName: id, lastName: 'Test' } });
      await prisma.user.create({
        data: {
          id,
          firstName: id,
          lastName: 'Test',
          email: `${id}@x.test`,
          password: 'x',
          imageUrl: '',
          status: 'ACTIVE',
          role: 'STUDENT',
          creditClientId: `client-${id}`,
        },
      });
    }
    const product = await prisma.posProduct.create({
      data: { name: 'Abonnement 1 mois', price: 60, subscriptionDuration: 1, subscriptionUnit: 'MONTH', visibleToClients: true },
    });
    productId = product.id;
  });

  it('frees the day: another pass can be asked for at once', async () => {
    const { subscriptionId, claimQrPayload } = await students.applyPass('ali', { productId });
    await expect(students.applyPass('ali', { productId })).rejects.toThrow('already applied');
    await students.cancelPassRequest('ali', subscriptionId);

    const state = await students.enter('ali');
    expect(state).toMatchObject({ todayApplication: null, canApply: true });
    await expect(till.claimPassQr(claimQrPayload)).rejects.toThrow('Unknown or invalid');
    await expect(students.applyPass('ali', { productId })).resolves.toBeDefined();
  });

  it('is refused once the till has scanned it', async () => {
    const { subscriptionId, claimQrPayload } = await students.applyPass('ali', { productId });
    await till.claimPassQr(claimQrPayload);
    await expect(students.cancelPassRequest('ali', subscriptionId)).rejects.toThrow('no longer be cancelled');
    expect(await prisma.subscription.count({ where: { id: subscriptionId, deletedAt: null } })).toBe(1);
  });

  it("is refused for someone else's request, a paid pass or a reward", async () => {
    const { subscriptionId } = await students.applyPass('ali', { productId });
    await expect(students.cancelPassRequest('sana', subscriptionId)).rejects.toThrow('no longer be cancelled');
    await prisma.subscription.update({ where: { id: subscriptionId }, data: { status: 'ACTIVE' } });
    await expect(students.cancelPassRequest('ali', subscriptionId)).rejects.toThrow('no longer be cancelled');
    await prisma.subscription.update({ where: { id: subscriptionId }, data: { status: 'DRAFT', note: 'ESPACE_REWARD' } });
    await expect(students.cancelPassRequest('ali', subscriptionId)).rejects.toThrow('no longer be cancelled');
  });
});
