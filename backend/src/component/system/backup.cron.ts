import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SystemStatusService } from './system-status.service';

@Injectable()
export class BackupCronService {
  constructor(private readonly system: SystemStatusService) {}

  /** Looks every hour, so a backup missed at 3 (server off, disk full) is made up the same day. */
  @Cron('20 * * * *', { name: 'nightly-backup', timeZone: 'Africa/Tunis' })
  async handleTick(): Promise<void> {
    await this.system.backupIfDue();
  }
}
