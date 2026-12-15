import { Injectable, Logger } from '@nestjs/common';
import { ESubscriptionStatus } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { toDateOnly } from 'src/component/pos/pos.utils';
import { demiJourEndPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { classifyTimedDayPass, isNightSupplement, MORNING_END_HOUR } from './student-pass-windows';
import { tunisDayKey, tunisHour } from './tunis-time';

@Injectable()
export class DemiJourNudgeService {
  private readonly logger = new Logger(DemiJourNudgeService.name);
  /** Tunis calendar day we already nudged this process for (a restart may send once more). */
  private nudgedDayKey: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
  ) {}

  /**
   * Called every minute. During the Tunis 15:00 hour, once per day, push every student
   * with an active Demi-journée (JOUR) pass about Supplément nuit.
   */
  async tick(now: Date = new Date()): Promise<{ sent: number; skipped: boolean }> {
    if (tunisHour(now) !== MORNING_END_HOUR) return { sent: 0, skipped: true };
    const dayKey = tunisDayKey(now);
    if (this.nudgedDayKey === dayKey) return { sent: 0, skipped: true };

    this.nudgedDayKey = dayKey;
    const sent = await this.notifyActiveJourPasses(dayKey, now);
    return { sent, skipped: false };
  }

  async notifyActiveJourPasses(dayKey: string, now: Date = new Date()): Promise<number> {
    const today = toDateOnly(dayKey);
    const subscriptions = await this.prisma.subscription.findMany({
      where: {
        deletedAt: null,
        status: ESubscriptionStatus.ACTIVE,
        startDate: { lte: today },
        endDate: { gte: today },
        client: { deletedAt: null, user: { isNot: null } },
      },
      select: {
        id: true,
        productName: true,
        duration: true,
        unit: true,
        clientId: true,
        client: { select: { user: { select: { id: true, deletedAt: true } } } },
      },
    });

    const payload = demiJourEndPush(dayKey);
    let sent = 0;
    // Already paid to stay: nothing to tell them.
    const seenClients = new Set(
      subscriptions.filter((pass) => isNightSupplement(pass.productName)).map((pass) => pass.clientId),
    );

    for (const subscription of subscriptions) {
      if (classifyTimedDayPass(subscription.productName, subscription.duration, subscription.unit) !== 'jour') {
        continue;
      }
      if (seenClients.has(subscription.clientId)) continue;
      seenClients.add(subscription.clientId);

      const user = subscription.client.user;
      if (!user || user.deletedAt) continue;

      try {
        const result = await this.pushService.sendToUser(user.id, payload);
        if (result.sent > 0) sent += 1;
      } catch (error: unknown) {
        this.logger.warn(
          `Demi-jour nudge failed for client ${subscription.clientId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    this.logger.log(
      `Demi-journée (JOUR) end nudge ${dayKey}: ${sent} push(es) for ${seenClients.size} student(s) (at ${now.toISOString()})`,
    );
    return sent;
  }
}
