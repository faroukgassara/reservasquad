import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { PushModule } from '../push/push.module';
import { StoryModule } from '../story/story.module';
import { MessageAdminController } from './message-admin.controller';
import { MessageAdminService } from './message-admin.service';
import { MessagePurgeCronService } from './message-purge.cron';
import { MessageController } from './message.controller';
import { MessageService } from './message.service';

@Module({
  imports: [PrismaModule, StoryModule, NotificationModule, PushModule, AuditModule],
  controllers: [MessageController, MessageAdminController],
  providers: [MessageService, MessageAdminService, MessagePurgeCronService],
})
export class MessageModule {}
