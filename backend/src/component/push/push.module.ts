import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { PushController } from './push.controller';
import { PushService } from './push.service';

@Module({
  imports: [PrismaModule],
  controllers: [PushController],
  providers: [PushService],
  // Used by the student events: points earned, referral, réclamation update, presence reward ready.
  exports: [PushService],
})
export class PushModule {}
