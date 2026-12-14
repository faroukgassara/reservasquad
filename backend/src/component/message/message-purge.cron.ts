import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { MessageAdminService } from './message-admin.service';

@Injectable()
export class MessagePurgeCronService {
  private readonly logger = new Logger(MessagePurgeCronService.name);

  constructor(private readonly messages: MessageAdminService) {}

  @Cron('37 4 * * *', { name: 'message-purge', timeZone: 'Africa/Tunis' })
  async handleTick(): Promise<void> {
    try {
      await this.messages.purge();
    } catch (error: unknown) {
      this.logger.error(`Message purge failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
