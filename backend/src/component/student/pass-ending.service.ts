import { Injectable, Logger } from '@nestjs/common';
import { ESubscriptionStatus, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { addDays, toDateOnly } from 'src/component/pos/pos.utils';
import { passEndingPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { noLaterPass } from './student-pass-today';
import { tunisDayKey } from './tunis-time';

const DAYS_BEFORE = 3;

@Injectable()
export class PassEndingService {
  private readonly logger = new Logger(PassEndingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
  ) {}

  /**
   * Tells students their pass ends in 3 days, then again on its last day. Safe to call as often as
   * wanted: each reminder is claimed in the database before it is sent, so it never goes out twice.
   */
  async remind(now: Date = new Date()): Promise<number> {
    const todayKey = tunisDayKey(now);
    const today = toDateOnly(todayKey);
    const soon = addDays(today, DAYS_BEFORE);
    const hasAccount = { deletedAt: null, user: { is: { deletedAt: null } } } satisfies Prisma.CreditClientWhereInput;

    const passes = await this.prisma.subscription.findMany({
      where: {
        deletedAt: null,
        status: ESubscriptionStatus.ACTIVE,
        startDate: { lte: today },
        NOT: { duration: 1, unit: 'DAY' },
        OR: [
          { endDate: soon, endingSoonNotifiedAt: null, client: { ...hasAccount, ...noLaterPass(soon) } },
          { endDate: today, lastDayNotifiedAt: null, client: { ...hasAccount, ...noLaterPass(today) } },
        ],
      },
      select: {
        id: true,
        productName: true,
        endDate: true,
        activatedAt: true,
        client: { select: { user: { select: { id: true } } } },
      },
    });

    let sent = 0;
    for (const pass of passes) {
      // Bought a few hours ago: the student knows how long it lasts.
      if (pass.activatedAt && tunisDayKey(pass.activatedAt) === todayKey) continue;
      const userId = pass.client.user?.id;
      if (!userId) continue;
      const lastDay = pass.endDate.getTime() === today.getTime();
      const claimed = lastDay
        ? await this.prisma.subscription.updateMany({
            where: { id: pass.id, lastDayNotifiedAt: null },
            data: { lastDayNotifiedAt: now },
          })
        : await this.prisma.subscription.updateMany({
            where: { id: pass.id, endingSoonNotifiedAt: null },
            data: { endingSoonNotifiedAt: now },
          });
      if (claimed.count !== 1) continue;
      this.pushService.notifyUser(userId, passEndingPush(pass, lastDay ? 0 : DAYS_BEFORE));
      sent += 1;
    }
    if (sent > 0) this.logger.log(`Pass ending reminders ${todayKey}: ${sent} sent`);
    return sent;
  }
}
