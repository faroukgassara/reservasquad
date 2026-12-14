import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { StoryAdminService } from './story-admin.service';

@Injectable()
export class StoryPurgeCronService {
  private readonly logger = new Logger(StoryPurgeCronService.name);

  constructor(private readonly stories: StoryAdminService) {}

  @Cron('17 * * * *', { name: 'story-purge', timeZone: 'Africa/Tunis' })
  async handleTick(): Promise<void> {
    try {
      await this.stories.purge();
    } catch (error: unknown) {
      this.logger.error(`Story purge failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
