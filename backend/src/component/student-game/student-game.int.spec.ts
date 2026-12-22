import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import type { EStudentGame } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { tunisWeekRange } from '../student/tunis-time';
import type { OralState } from './oral.rules';
import { QUESTIONS } from './questions';
import { RANK_STEPS, type RankedGame } from './rank.rules';
import { StudentGameService } from './student-game.service';
import { bookOffset, replayTower, TOWER } from './tower.rules';

/**
 * The ranked games against a real database. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

/** Taps of a tower with `perfect` perfect books, then books that shrink it until it falls. */
function tapsFor(perfect: number): number[] {
  const at = (n: number, offset: number) => {
    const speed = Math.abs(bookOffset(n, 1) - bookOffset(n, 0)) * 1000;
    return Math.round(((TOWER.reach - offset) / speed) * 1000);
  };
  const taps = Array.from({ length: perfect }, (_, i) => at(i + 1, 0));
  for (const offset of [110, 70, 60]) {
    taps.push(at(taps.length + 1, offset));
    if (replayTower(taps).fallen) break;
  }
  return taps;
}

const NOBODY = { entries: [] };

suite('ranked games', () => {
  let prisma: PrismaService;
  let games: StudentGameService;
  let me: { userId: string; clientId: string };

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    games = new StudentGameService(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.studentGameRun.deleteMany();
    me = await student('Amira', 'Ben Salah');
  });

  async function student(firstName: string, lastName: string, user: Record<string, unknown> = {}) {
    const client = await prisma.creditClient.create({ data: { firstName, lastName, pointsBalance: 7 } });
    const { id } = await prisma.user.create({
      data: {
        firstName,
        lastName,
        email: `${randomUUID()}@games.test`,
        password: 'x',
        imageUrl: '',
        role: 'STUDENT',
        status: 'ACTIVE',
        creditClient: { connect: { id: client.id } },
        ...user,
      },
    });
    return { userId: id, clientId: client.id };
  }

  /** A game that already has its score. */
  const scored = (clientId: string, score: number, scoredAt = new Date(), game: EStudentGame = 'BOOK_TOWER') =>
    prisma.studentGameRun.create({ data: { clientId, game, seed: 1, score, level: 1, scoredAt } });

  /** Starts a game as if it had begun ten minutes ago, long enough to have really played it. */
  async function started(game: RankedGame, userId = me.userId) {
    const run = await games.start(userId, game);
    await prisma.studentGameRun.update({ where: { id: run.runId }, data: { createdAt: new Date(Date.now() - 600_000) } });
    return run;
  }

  const runOf = (id: string) => prisma.studentGameRun.findUniqueOrThrow({ where: { id } });

  describe('tower', () => {
    it('counts the points itself from the taps', async () => {
      const taps = tapsFor(12);
      const { runId } = await started('BOOK_TOWER');

      const result = await games.finish(me.userId, runId, { taps });

      const played = replayTower(taps);
      expect(result).toMatchObject({ score: played.score, level: played.level, isRecord: false, previousRank: 0 });
      expect(result.stats).toMatchObject({ game: 'BOOK_TOWER', best: played.score, points: played.score });
      const alone = { entries: [{ place: 1, name: 'Amira B.', score: played.score, me: true }] };
      expect(result.rankings).toEqual({ week: alone, allTime: alone });
    });

    it('refuses a game that took less time than its taps', async () => {
      const { runId } = await games.start(me.userId, 'BOOK_TOWER');
      await expect(games.finish(me.userId, runId, { taps: tapsFor(12) })).rejects.toThrow('does not add up');
      expect(await runOf(runId)).toMatchObject({ score: 0, scoredAt: null });
    });

    it('counts a game once, however often it is sent', async () => {
      const taps = tapsFor(5);
      const { runId } = await started('BOOK_TOWER');
      const [first, second] = await Promise.all([
        games.finish(me.userId, runId, { taps }),
        games.finish(me.userId, runId, { taps }),
      ]);
      const third = await games.finish(me.userId, runId, { taps: tapsFor(30) });

      expect(second.stats.points).toBe(first.score);
      expect(third).toEqual(first);
    });

    it("does not touch another student's game", async () => {
      const other = await student('Karim', 'Trabelsi');
      const { runId } = await started('BOOK_TOWER', other.userId);
      await expect(games.finish(me.userId, runId, { taps: tapsFor(3) })).rejects.toThrow('Game not found');
    });

    it('keeps a game without points out of the rankings', async () => {
      const { runId } = await started('BOOK_TOWER');
      const result = await games.finish(me.userId, runId, { taps: [] });
      expect(result).toMatchObject({ score: 0, stats: { best: 0 }, rankings: { week: NOBODY, allTime: NOBODY } });
    });

    it('says when the record is beaten, but not for the first game', async () => {
      await scored(me.clientId, 100);
      const { runId } = await started('BOOK_TOWER');
      expect((await games.finish(me.userId, runId, { taps: tapsFor(12) })).isRecord).toBe(true);
      await scored(me.clientId, 9000);
      const next = await started('BOOK_TOWER');
      expect((await games.finish(me.userId, next.runId, { taps: tapsFor(12) })).isRecord).toBe(false);
    });
  });

  describe('grand oral', () => {
    const stateOf = async (runId: string) => (await runOf(runId)).state as unknown as OralState;
    const rightPlace = async (runId: string) => (await stateOf(runId)).order.indexOf(0);

    async function answerRight(runId: string) {
      const { step, order } = await stateOf(runId);
      return games.answer(me.userId, runId, { step, choice: order.indexOf(0) });
    }

    it('gives a question without telling the answer', async () => {
      const { oral, runId } = await games.start(me.userId, 'GRAND_ORAL');
      const question = QUESTIONS.find((q) => q.fr[0] === oral.fr.question);
      expect(question.level).toBe(1);
      expect([...oral.en.answers].sort()).toEqual([...question.en.slice(1)].sort());
      expect(Object.keys(oral).sort()).toEqual(['ar', 'en', 'fr', 'hidden', 'level', 'startsInMs', 'step', 'timeMs', 'used']);
      expect(await runOf(runId)).toMatchObject({ score: 0, level: 0, scoredAt: null });
    });

    it('saves the points after each right answer, so leaving loses nothing', async () => {
      const { runId } = await games.start(me.userId, 'GRAND_ORAL');
      const first = await answerRight(runId);
      expect(first).toMatchObject({ right: true, points: 150, score: 150, result: null });
      expect(first.next).toMatchObject({ step: 2, level: 2 });
      expect(first.next.startsInMs).toBeGreaterThan(1000);

      const second = await answerRight(runId);
      expect(second.score).toBe(450);
      expect(await runOf(runId)).toMatchObject({ score: 450, level: 2, scoredAt: expect.any(Date) });
      expect((await games.overview(me.userId)).games.find((g) => g.game === 'GRAND_ORAL')).toMatchObject({ best: 450, points: 450 });
    });

    it('ends on a wrong answer, with the right one and the result', async () => {
      const { runId } = await games.start(me.userId, 'GRAND_ORAL');
      await answerRight(runId);
      const good = await rightPlace(runId);
      const end = await games.answer(me.userId, runId, { step: 2, choice: (good + 1) % 4 });
      expect(end).toMatchObject({ right: false, late: false, answer: good, points: 0, score: 150, next: null });
      expect(end.result).toMatchObject({ score: 150, level: 1, stats: { points: 150 } });
      await expect(games.answer(me.userId, runId, { step: 3, choice: 0 })).rejects.toThrow('This question is over');
    });

    it('counts an answer once when it is sent twice', async () => {
      const { runId } = await games.start(me.userId, 'GRAND_ORAL');
      const choice = await rightPlace(runId);
      const replies = await Promise.all([1, 2, 3].map(() => games.answer(me.userId, runId, { step: 1, choice })));
      for (const reply of replies) {
        expect(reply).toMatchObject({ right: true, points: 150, score: 150, next: { step: 2 } });
        // The same next question, with its answers in the order that was saved.
        expect(reply.next.fr).toEqual(replies[0].next.fr);
      }
      expect(await runOf(runId)).toMatchObject({ score: 150, level: 1 });
    });

    it('gives the same end again when the last answer is sent twice', async () => {
      const { runId } = await games.start(me.userId, 'GRAND_ORAL');
      const end = await games.answer(me.userId, runId, { step: 1, choice: null });
      expect(end).toMatchObject({ late: true, result: { score: 0 } });
      expect(await games.answer(me.userId, runId, { step: 1, choice: await rightPlace(runId) })).toEqual(end);
    });

    it('gives each help once', async () => {
      const { runId } = await games.start(me.userId, 'GRAND_ORAL');
      const half = await games.help(me.userId, runId, { help: 'FIFTY' });
      expect(half.hidden).toHaveLength(2);
      expect(half.hidden).not.toContain(await rightPlace(runId));
      const other = await games.help(me.userId, runId, { help: 'SKIP' });
      expect(other).toMatchObject({ step: 2, level: 1, hidden: [], used: ['FIFTY', 'SKIP'] });
      expect((await games.help(me.userId, runId, { help: 'SKIP' })).step).toBe(2);
      expect((await games.help(me.userId, runId, { help: 'TIME' })).timeMs).toBe(30_000);
    });

    it('does not ask the questions of the last game again', async () => {
      const first = await games.start(me.userId, 'GRAND_ORAL');
      const second = await games.start(me.userId, 'GRAND_ORAL');
      expect(second.oral.fr.question).not.toBe(first.oral.fr.question);
    });

    it('can be won', async () => {
      const { runId } = await games.start(me.userId, 'GRAND_ORAL');
      let reply = await answerRight(runId);
      while (reply.next) reply = await answerRight(runId);
      expect(reply).toMatchObject({ right: true, result: { level: 12, score: 11_700 } });
    });
  });

  describe('rankings', () => {
    type Ranking = Awaited<ReturnType<StudentGameService['rankings']>>['week'];
    const shown = ({ entries }: Ranking) => entries.map((entry) => [entry.place, entry.name, entry.score, entry.me]);

    it("ranks each student's best game of the week, the first to reach a score ahead", async () => {
      const [karim, sana] = [await student('Karim', 'Trabelsi'), await student('Sana', 'Gharbi')];
      // Never before Monday, and always in this order, even just after midnight.
      const minutesAgo = (n: number) => new Date(Math.max(tunisWeekRange().start.getTime(), Date.now() - n * 60_000) + 10 - n);
      await scored(me.clientId, 300, minutesAgo(5));
      await scored(me.clientId, 500, minutesAgo(3));
      await scored(karim.clientId, 500, minutesAgo(1));
      await scored(sana.clientId, 900, minutesAgo(1));
      await scored(sana.clientId, 9999, minutesAgo(1), 'GRAND_ORAL');

      const { week } = await games.rankings(me.userId, 'BOOK_TOWER');
      expect(shown(week)).toEqual([
        [1, 'Sana G.', 900, false],
        [2, 'Amira B.', 500, true],
        [3, 'Karim T.', 500, false],
      ]);
    });

    it("ranks each student's best game ever, the first to reach a score ahead", async () => {
      const [karim, sana] = [await student('Karim', 'Trabelsi'), await student('Sana', 'Gharbi')];
      const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
      await scored(karim.clientId, 900, daysAgo(30));
      await scored(me.clientId, 900, daysAgo(400));
      await scored(me.clientId, 700, daysAgo(20));
      await scored(sana.clientId, 950, daysAgo(8));
      await scored(sana.clientId, 9999, daysAgo(8), 'GRAND_ORAL');

      const { week, allTime } = await games.rankings(me.userId, 'BOOK_TOWER');
      expect(week).toEqual(NOBODY);
      expect(shown(allTime)).toEqual([
        [1, 'Sana G.', 950, false],
        [2, 'Amira B.', 900, true],
        [3, 'Karim T.', 900, false],
      ]);
    });

    it('starts the week again on Monday at midnight in Tunis, never the ranking of all time', async () => {
      const { start } = tunisWeekRange();
      const scores = async () => {
        const { week, allTime } = await games.rankings(me.userId, 'BOOK_TOWER');
        return { week: week.entries.map((entry) => entry.score), allTime: allTime.entries.map((entry) => entry.score) };
      };
      await scored(me.clientId, 800, new Date(start.getTime() - 1));
      expect(await scores()).toEqual({ week: [], allTime: [800] });

      await scored(me.clientId, 200, start);
      expect(await scores()).toEqual({ week: [200], allTime: [800] });
      // The record and the points stay.
      const { games: all } = await games.overview(me.userId);
      expect(all[0]).toMatchObject({ best: 800, points: 1000 });
    });

    it('shows the first ten, and my own place below them', async () => {
      for (let i = 0; i < 12; i++) await scored((await student(`Etudiant${i}`, 'Test')).clientId, 1000 + i);
      await scored(me.clientId, 50);
      const { week, allTime } = await games.rankings(me.userId, 'BOOK_TOWER');
      for (const { entries } of [week, allTime]) {
        expect(entries).toHaveLength(11);
        expect(entries.at(-1)).toMatchObject({ place: 13, me: true, score: 50 });
      }
    });

    it('leaves out closed accounts, and never sends an id or a full last name', async () => {
      await scored((await student('Parti', 'Ancien', { deletedAt: new Date() })).clientId, 999);
      await scored((await student('Bloque', 'Compte', { status: 'INACTIVE' })).clientId, 998);
      await scored(me.clientId, 10);
      const rankings = await games.rankings(me.userId, 'BOOK_TOWER');
      const onlyMe = { entries: [{ place: 1, name: 'Amira B.' }] };
      expect(rankings).toMatchObject({ week: onlyMe, allTime: onlyMe });
      expect(JSON.stringify(rankings)).not.toMatch(/Salah|clientId/);
      expect(JSON.stringify(rankings)).not.toContain(me.clientId);
    });
  });

  describe('ranks', () => {
    it('adds up every game ever played, for each game apart', async () => {
      const [, silver, gold] = RANK_STEPS.BOOK_TOWER;
      await scored(me.clientId, silver - 100, new Date('2026-01-05T10:00:00Z'));
      const { runId } = await started('BOOK_TOWER');
      const result = await games.finish(me.userId, runId, { taps: tapsFor(12) });

      expect(result.previousRank).toBe(0);
      expect(result.stats.rank).toEqual({ index: 1, from: silver, next: gold });
      const { games: all } = await games.overview(me.userId);
      expect(all.map((g) => [g.game, g.rank.index])).toEqual([
        ['BOOK_TOWER', 1],
        ['GRAND_ORAL', 0],
      ]);
    });
  });

  it('leaves out the doctorate, a removed game whose old runs stay in the database', async () => {
    const old = await scored(me.clientId, 900, new Date(), 'DOCTORATE');
    expect((await games.overview(me.userId)).games).toMatchObject([
      { game: 'BOOK_TOWER', points: 0 },
      { game: 'GRAND_ORAL', points: 0 },
    ]);
    await expect(games.finish(me.userId, old.id, { taps: [] })).rejects.toThrow('Game not found');
  });

  it("never changes the app's own points", async () => {
    const ledger = await prisma.studentPointLedger.count();
    const { runId } = await started('BOOK_TOWER');
    await games.finish(me.userId, runId, { taps: tapsFor(40) });
    const client = await prisma.creditClient.findUniqueOrThrow({ where: { id: me.clientId } });
    expect(Number(client.pointsBalance)).toBe(7);
    expect(await prisma.studentPointLedger.count()).toBe(ledger);
  });

  it('refuses an account without a client', async () => {
    const lonely = await prisma.user.create({
      data: { firstName: 'Sans', lastName: 'Client', email: `${randomUUID()}@games.test`, password: 'x', imageUrl: '', role: 'STUDENT', status: 'ACTIVE' },
    });
    await expect(games.overview(lonely.id)).rejects.toThrow('No client linked');
  });
});
