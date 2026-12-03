import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DemiJourNudgeService } from './demi-jour-nudge.service';

@Injectable()
export class DemiJourNudgeCronService {
  private readonly logger = new Logger(DemiJourNudgeCronService.name);

  constructor(private readonly nudgeService: DemiJourNudgeService) {}

  /** Every minute: when Tunis clocks hit 15:00, nudge active Demi-journée (JOUR) students. */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'demi-jour-end-nudge' })
  async handleTick(): Promise<void> {
    try {
      const { sent, skipped } = await this.nudgeService.tick();
      if (!skipped && sent >= 0) {
        this.logger.log(`Demi-jour end nudge tick: ${sent} notification(s) sent`);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Demi-jour end nudge failed: ${message}`);
    }
  }
}
