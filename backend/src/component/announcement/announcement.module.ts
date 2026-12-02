import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { PushModule } from '../push/push.module';
import { AnnouncementController } from './announcement.controller';
import { AnnouncementCronService } from './announcement.cron';
import { AnnouncementService } from './announcement.service';

@Module({
  imports: [PrismaModule, AuditModule, PushModule],
  controllers: [AnnouncementController],
  providers: [AnnouncementService, AnnouncementCronService],
})
export class AnnouncementModule {}
