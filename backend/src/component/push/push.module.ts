import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { NotificationModule } from '../notification/notification.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';

@Module({
  // NotificationModule shows the same notification at once in an open app.
  imports: [PrismaModule, NotificationModule],
  controllers: [PushController],
  providers: [PushService],
  // Used by the student events: points earned, referral, réclamation update, presence reward ready.
  exports: [PushService],
})
export class PushModule {}
