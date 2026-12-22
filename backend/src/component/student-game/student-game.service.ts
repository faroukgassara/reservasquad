import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { AnswerOralDto, FinishGameDto, OralHelpDto } from 'src/dto/student/game.dto';
import { Prisma, type StudentGameRun } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { publicName } from '../story/story.rules';
import { tunisWeekRange } from '../student/tunis-time';
import { answerOral, helpOral, planOral, startOral, viewOral, type OralState } from './oral.rules';
import { QUESTIONS } from './questions';
import { RankedGame, rankOf } from './rank.rules';
import { replayTower, towerDuration } from './tower.rules';

const GAMES = Object.values(RankedGame);
const TOP = 10;
const ALWAYS = new Date(0);
/** The questions of this many last orals are kept for later. */
const ORALS_REMEMBERED = 30;
/** Clocks and networks are never exact. */
const CLOCK_MARGIN_MS = 1_000;

const random = () => randomInt(2 ** 32) / 2 ** 32;

interface PlaceRow {
  clientId: string;
  firstName: string;
  lastName: string;
  score: number;
  place: number;
}

/**
 * The two ranked games. The phone draws them, the server counts the points: it plays the tower again from the
 * taps, and keeps the answers of the oral. These points have nothing to do with the loyalty points.
 */
@Injectable()
export class StudentGameService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(userId: string) {
    const clientId = await this.clientOf(userId);
    return { games: await this.stats(clientId, GAMES) };
  }

  /** The best students of the week and of all time, and the student's own place when it is further down. */
  async rankings(userId: string, game: RankedGame) {
    return this.rankingsFor(await this.clientOf(userId), game);
  }

  async start(userId: string, game: RankedGame) {
    const clientId = await this.clientOf(userId);
    const now = Date.now();
    const state = game === 'GRAND_ORAL' ? startOral(planOral(QUESTIONS, await this.recentQuestions(clientId), random), now, random) : null;
    const run = await this.prisma.studentGameRun.create({
      data: { clientId, game, seed: randomInt(1, 2 ** 31), ...(state && { state: toJson(state) }) },
    });
    return { runId: run.id, seed: run.seed, oral: state && this.view(state, now) };
  }

  /** Counts a tower. Sent twice, it gives the same result twice. */
  async finish(userId: string, runId: string, { taps }: FinishGameDto) {
    const clientId = await this.clientOf(userId);
    const run = await this.prisma.studentGameRun.findFirst({ where: { id: runId, clientId, game: 'BOOK_TOWER' } });
    if (!run) throw new NotFoundException('Game not found');
    if (!run.scoredAt) {
      const fits = towerDuration(taps) <= Date.now() - run.createdAt.getTime() + CLOCK_MARGIN_MS;
      const tower = fits ? replayTower(taps) : null;
      if (!tower) throw new BadRequestException('This game does not add up');
      await this.prisma.studentGameRun.updateMany({
        where: { id: run.id, scoredAt: null },
        data: { score: tower.score, level: tower.level, scoredAt: new Date() },
      });
    }
    return this.result('BOOK_TOWER', await this.prisma.studentGameRun.findUniqueOrThrow({ where: { id: run.id } }));
  }

  async answer(userId: string, runId: string, { step, choice }: AnswerOralDto) {
    const clientId = await this.clientOf(userId);
    const now = Date.now();
    const { run, state } = await this.oralTurn(clientId, runId, (before) => {
      // The reply was lost on its way and the phone asks again.
      if (before.last?.step === step) return before;
      if (before.over || before.step !== step) throw new ConflictException('This question is over');
      return answerOral(before, choice, now, random);
    });
    const { right, late, answer, points } = state.last;
    return {
      right,
      late,
      answer,
      points,
      score: run.score,
      next: state.over ? null : this.view(state, now),
      result: state.over ? await this.result('GRAND_ORAL', run) : null,
    };
  }

  async help(userId: string, runId: string, { help }: OralHelpDto) {
    const clientId = await this.clientOf(userId);
    const now = Date.now();
    const { state } = await this.oralTurn(clientId, runId, (before) => {
      if (before.over) throw new ConflictException('This question is over');
      return helpOral(before, help, now, random);
    });
    return this.view(state, now);
  }

  private async clientOf(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { creditClient: { select: { id: true, deletedAt: true } } },
    });
    const client = user?.creditClient;
    if (!client || client.deletedAt) throw new ForbiddenException('No client linked');
    return client.id;
  }

  /** One turn of an oral. Its row is locked: two taps at once are played one after the other. */
  private async oralTurn(clientId: string, runId: string, turn: (state: OralState) => OralState) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentGameRun" WHERE "id" = ${runId} FOR UPDATE`;
      const run = await tx.studentGameRun.findFirst({ where: { id: runId, clientId, game: 'GRAND_ORAL' } });
      if (!run) throw new NotFoundException('Game not found');
      const before = run.state as unknown as OralState;
      const state = turn(before);
      if (state === before) return { run, state };
      const won = state.passed > before.passed;
      const data = {
        state: toJson(state),
        ...(won && { score: run.score + state.last.points, level: state.passed, scoredAt: new Date() }),
      };
      return { run: await tx.studentGameRun.update({ where: { id: run.id }, data }), state };
    });
  }

  private view(state: OralState, now: number) {
    return viewOral(state, QUESTIONS.find(({ id }) => id === state.question), now);
  }

  /** The questions this student had lately, the newest first. */
  private async recentQuestions(clientId: string): Promise<string[]> {
    const runs = await this.prisma.studentGameRun.findMany({
      where: { clientId, game: 'GRAND_ORAL' },
      orderBy: { createdAt: 'desc' },
      take: ORALS_REMEMBERED,
      select: { state: true },
    });
    return runs.flatMap(({ state }) => [...(state as unknown as OralState).asked].reverse());
  }

  /** What the end screen shows. It compares with the games before this one, so it never changes. */
  private async result(game: RankedGame, run: StudentGameRun) {
    const { clientId, score, level } = run;
    const [before, [stats], rankings] = await Promise.all([
      this.prisma.studentGameRun.aggregate({
        where: { clientId, game, id: { not: run.id }, scoredAt: run.scoredAt ? { lt: run.scoredAt } : { not: null } },
        _max: { score: true },
        _sum: { score: true },
      }),
      this.stats(clientId, [game]),
      this.rankingsFor(clientId, game),
    ]);
    return {
      score,
      level,
      // The first game has no record to beat.
      isRecord: before._max.score > 0 && score > before._max.score,
      previousRank: rankOf(game, before._sum.score ?? 0).index,
      stats,
      rankings,
    };
  }

  private async stats(clientId: string, games: RankedGame[]) {
    const totals = await this.prisma.studentGameRun.groupBy({
      by: ['game'],
      where: { clientId, game: { in: games }, scoredAt: { not: null } },
      _max: { score: true },
      _sum: { score: true },
    });
    return games.map((game) => {
      const total = totals.find((row) => row.game === game);
      const points = total?._sum.score ?? 0;
      return { game, best: total?._max.score ?? 0, points, rank: rankOf(game, points) };
    });
  }

  private async rankingsFor(clientId: string, game: RankedGame) {
    const [week, allTime] = await Promise.all(
      [tunisWeekRange().start, ALWAYS].map((since) => this.rankingSince(since, clientId, game)),
    );
    return { week, allTime };
  }

  /**
   * The best game of each student since a date, ranked: the first ten, and this student wherever they are.
   * On equal scores, the first to reach it is ahead.
   */
  private async rankingSince(since: Date, clientId: string, game: RankedGame) {
    const rows = await this.prisma.$queryRaw<PlaceRow[]>`
      WITH best AS (
        SELECT DISTINCT ON (r."clientId") r."clientId", r."score", r."scoredAt", c."firstName", c."lastName"
        FROM "StudentGameRun" r
        JOIN "CreditClient" c ON c."id" = r."clientId" AND c."deletedAt" IS NULL
        JOIN "User" u ON u."creditClientId" = c."id"
         AND u."deletedAt" IS NULL AND u."role" = 'STUDENT' AND u."status" = 'ACTIVE'
        WHERE r."game" = ${game}::"EStudentGame" AND r."scoredAt" >= ${since} AND r."score" > 0
        ORDER BY r."clientId", r."score" DESC, r."scoredAt"
      ), placed AS (
        SELECT "clientId", "firstName", "lastName", "score",
               ROW_NUMBER() OVER (ORDER BY "score" DESC, "scoredAt", "clientId")::int AS "place"
        FROM best
      )
      SELECT * FROM placed WHERE "place" <= ${TOP} OR "clientId" = ${clientId} ORDER BY "place"`;
    return {
      entries: rows.map((row) => ({
        place: row.place,
        name: publicName(row),
        score: row.score,
        me: row.clientId === clientId,
      })),
    };
  }
}

function toJson(state: OralState): Prisma.InputJsonValue {
  return state as unknown as Prisma.InputJsonValue;
}
