import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { PushModule } from '../push/push.module';
import { StoryAdminController } from './story-admin.controller';
import { StoryAdminService } from './story-admin.service';
import { StoryFiles } from './story-files';
import { StoryPurgeCronService } from './story-purge.cron';
import { StoryController } from './story.controller';
import { StoryService } from './story.service';

@Module({
  imports: [PrismaModule, NotificationModule, PushModule, AuditModule],
  controllers: [StoryController, StoryAdminController],
  providers: [StoryService, StoryAdminService, { provide: StoryFiles, useFactory: () => new StoryFiles() }, StoryPurgeCronService],
  exports: [StoryService],
})
export class StoryModule {}
