import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PassEndingService } from './pass-ending.service';

@Injectable()
export class PassEndingCronService {
  private readonly logger = new Logger(PassEndingCronService.name);

  constructor(private readonly passEnding: PassEndingService) {}

  /** From 10:00 Tunis, then every 10 minutes until the evening: catches up if the server was off at 10. */
  @Cron('*/10 10-21 * * *', { name: 'pass-ending-reminders', timeZone: 'Africa/Tunis' })
  async handleTick(): Promise<void> {
    try {
      await this.passEnding.remind();
    } catch (error: unknown) {
      this.logger.error(`Pass ending reminders failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
