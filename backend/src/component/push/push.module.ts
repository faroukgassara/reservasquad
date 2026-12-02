import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { PushBackofficeController, PushController } from './push.controller';
import { PushService } from './push.service';

@Module({
  imports: [PrismaModule],
  controllers: [PushController, PushBackofficeController],
  providers: [PushService],
  // The student events (réclamation reply, referral, points, reward ready) will call sendToUser.
  exports: [PushService],
})
export class PushModule {}
