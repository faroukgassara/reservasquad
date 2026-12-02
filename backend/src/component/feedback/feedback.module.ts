import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { PushModule } from '../push/push.module';
import { FeedbackBackofficeController, StudentFeedbackController } from './feedback.controller';
import { FeedbackService } from './feedback.service';

@Module({
  imports: [PrismaModule, AuditModule, NotificationModule, PushModule],
  controllers: [StudentFeedbackController, FeedbackBackofficeController],
  providers: [FeedbackService],
})
export class FeedbackModule {}
