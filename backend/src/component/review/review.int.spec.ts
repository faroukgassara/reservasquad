import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReviewService } from './review.service';

/**
 * Asking for a Google review. Throwaway local database only:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

/** 20:00 in Tunis. */
const evening = (key: string) => new Date(`${key}T19:00:00.000Z`);

suite('asking for a Google review', () => {
  let prisma: PrismaService;
  let reviews: ReviewService;
  const notifyUser = jest.fn<any>();

  const visit = (who: string, ...days: string[]) =>
    prisma.studentPresenceDay.createMany({
      data: days.map((day) => ({ clientId: `client-${who}`, day: new Date(`${day}T00:00:00.000Z`) })),
    });

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    reviews = new ReviewService(prisma, { notifyUser } as never);
  });
  afterAll(() => prisma.$disconnect());

  beforeEach(async () => {
    notifyUser.mockClear();
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "User", "CreditClient" RESTART IDENTITY CASCADE');
    for (const who of ['ali', 'sara']) {
      await prisma.creditClient.create({ data: { id: `client-${who}`, firstName: who, lastName: 'Test' } });
      await prisma.user.create({
        data: {
          id: who, firstName: who, lastName: 'Test', email: `${who}@example.test`, password: 'x', imageUrl: '',
          role: 'STUDENT', status: 'ACTIVE', creditClientId: `client-${who}`,
        },
      });
    }
  });

  it('asks on the evening of the third visit, once, and only who came', async () => {
    await visit('ali', '2026-12-14', '2026-12-15');
    await visit('sara', '2026-12-01', '2026-12-02', '2026-12-03');
    expect(await reviews.askTodaysVisitors(evening('2026-12-15'))).toBe(0);
    expect(await reviews.status('ali')).toEqual({ ask: false, visits: 2 });

    await visit('ali', '2026-12-16');
    const both = await Promise.all([1, 2].map(() => reviews.askTodaysVisitors(evening('2026-12-16'))));
    expect(both.reduce((a, b) => a + b, 0)).toBe(1);
    expect(notifyUser).toHaveBeenCalledTimes(1);
    expect(notifyUser).toHaveBeenCalledWith('ali', expect.objectContaining({ title: 'Déjà 3 visites, merci !' }));
    expect(await reviews.status('ali')).toEqual({ ask: true, visits: 3 });
    expect(await reviews.status('sara')).toEqual({ ask: false, visits: 3 });
  });

  it('reminds once on a later visit, then stops', async () => {
    await visit('ali', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-10', '2026-12-20');
    expect(await reviews.askTodaysVisitors(evening('2026-12-03'))).toBe(1);
    await reviews.dismissed('ali', evening('2026-12-03'));
    expect((await reviews.status('ali')).ask).toBe(false);
    expect(await reviews.askTodaysVisitors(evening('2026-12-05'))).toBe(0);
    expect(await reviews.askTodaysVisitors(evening('2026-12-10'))).toBe(1);
    expect((await reviews.status('ali')).ask).toBe(true);
    await reviews.dismissed('ali', evening('2026-12-10'));
    expect(await reviews.askTodaysVisitors(evening('2026-12-20'))).toBe(0);
  });

  it('never asks after they opened Google, and counts it', async () => {
    await visit('ali', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-20');
    await visit('sara', '2026-12-01', '2026-12-02', '2026-12-20');
    await reviews.askTodaysVisitors(evening('2026-12-03'));
    await reviews.opened('ali');
    // Sara uses the link by herself, before being asked; twice counts once.
    await Promise.all([reviews.opened('sara'), reviews.opened('sara')]);
    expect(await reviews.askTodaysVisitors(evening('2026-12-20'))).toBe(0);
    expect(await reviews.stats()).toEqual({ asked: 1, openedAfterAsk: 1, opened: 2 });
  });

  it('ignores staff looking at the student space', async () => {
    expect(await reviews.status('nobody')).toEqual({ ask: false, visits: 0 });
    await expect(reviews.opened('nobody')).resolves.toEqual({ ask: false });
    await expect(reviews.dismissed('nobody')).resolves.toEqual({ ask: false });
    expect(await reviews.stats()).toEqual({ asked: 0, openedAfterAsk: 0, opened: 0 });
  });
});
