import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AnnouncementService } from './announcement.service';

@Injectable()
export class AnnouncementCronService {
  private readonly logger = new Logger(AnnouncementCronService.name);

  constructor(private readonly announcementService: AnnouncementService) {}

  /** Every minute: sends the planned announcements whose time has come (also catches up after a restart). */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'announcements-send-due' })
  async sendDue(): Promise<void> {
    try {
      const sent = await this.announcementService.sendDue();
      if (sent > 0) this.logger.log(`Sent ${sent} scheduled announcement(s)`);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Scheduled announcements job failed: ${message}`);
    }
  }
}
