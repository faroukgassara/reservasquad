import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { toDateOnly } from 'src/component/pos/pos.utils';
import { reviewAskPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { tunisDayKey } from '../student/tunis-time';
import { isReviewAskOpen, ReviewAskState, shouldAskForReview } from './review.rules';

const STATE_SELECT = {
  askCount: true,
  lastAskedAt: true,
  dismissedAt: true,
  openedAt: true,
} satisfies Prisma.GoogleReviewAskSelect;

const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

@Injectable()
export class ReviewService {
  private readonly logger = new Logger(ReviewService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
  ) {}

  /**
   * Asks the students who came today, when it is their turn. Safe to call as often as wanted:
   * each question is claimed in the database before it is sent, so it never goes out twice.
   */
  async askTodaysVisitors(now: Date = new Date()): Promise<number> {
    const todayKey = tunisDayKey(now);
    const visitors = await this.prisma.creditClient.findMany({
      where: {
        deletedAt: null,
        user: { is: { deletedAt: null, status: 'ACTIVE', role: 'STUDENT' } },
        presenceDays: { some: { day: toDateOnly(todayKey) } },
      },
      select: {
        id: true,
        user: { select: { id: true } },
        googleReviewAsk: { select: STATE_SELECT },
        _count: { select: { presenceDays: true } },
      },
    });

    let sent = 0;
    for (const visitor of visitors) {
      const visits = visitor._count.presenceDays;
      if (!visitor.user || !shouldAskForReview(visits, visitor.googleReviewAsk, now)) continue;
      if (!(await this.claim(visitor.id, visitor.googleReviewAsk, now))) continue;
      this.pushService.notifyUser(visitor.user.id, reviewAskPush(visits));
      sent += 1;
    }
    if (sent > 0) this.logger.log(`Google review questions ${todayKey}: ${sent} sent`);
    return sent;
  }

  private async claim(clientId: string, state: ReviewAskState | null, now: Date): Promise<boolean> {
    if (!state) {
      try {
        await this.prisma.googleReviewAsk.create({
          data: { clientId, askCount: 1, firstAskedAt: now, lastAskedAt: now },
        });
        return true;
      } catch (error: unknown) {
        if (isDuplicate(error)) return false;
        throw error;
      }
    }
    const claimed = await this.prisma.googleReviewAsk.updateMany({
      where: { clientId, askCount: state.askCount, openedAt: null },
      data: { askCount: { increment: 1 }, lastAskedAt: now },
    });
    return claimed.count === 1;
  }

  /** Whether the home page shows the question. Staff previewing the student space never see it. */
  async status(userId: string) {
    const client = await this.prisma.creditClient.findFirst({
      where: { deletedAt: null, user: { is: { id: userId } } },
      select: { googleReviewAsk: { select: STATE_SELECT }, _count: { select: { presenceDays: true } } },
    });
    return {
      ask: isReviewAskOpen(client?.googleReviewAsk ?? null),
      visits: client?._count.presenceDays ?? 0,
    };
  }

  /** They opened the Google review page. Only the first time is kept. */
  async opened(userId: string, now: Date = new Date()) {
    const clientId = await this.clientIdOf(userId);
    if (clientId) {
      await this.prisma.googleReviewAsk.createMany({ data: [{ clientId }], skipDuplicates: true });
      await this.prisma.googleReviewAsk.updateMany({ where: { clientId, openedAt: null }, data: { openedAt: now } });
    }
    return { ask: false };
  }

  /** "Not now", or they went to report a problem: the same for both. */
  async dismissed(userId: string, now: Date = new Date()) {
    const clientId = await this.clientIdOf(userId);
    if (clientId) await this.prisma.googleReviewAsk.updateMany({ where: { clientId }, data: { dismissedAt: now } });
    return { ask: false };
  }

  /** For the admins: students asked, and students who opened Google. */
  async stats() {
    const [asked, openedAfterAsk, opened] = await Promise.all([
      this.prisma.googleReviewAsk.count({ where: { askCount: { gt: 0 } } }),
      this.prisma.googleReviewAsk.count({ where: { askCount: { gt: 0 }, openedAt: { not: null } } }),
      this.prisma.googleReviewAsk.count({ where: { openedAt: { not: null } } }),
    ]);
    return { asked, openedAfterAsk, opened };
  }

  private async clientIdOf(userId: string): Promise<string | null> {
    const client = await this.prisma.creditClient.findFirst({
      where: { deletedAt: null, user: { is: { id: userId } } },
      select: { id: true },
    });
    return client?.id ?? null;
  }
}
