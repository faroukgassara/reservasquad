import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { OpeningCalendarSettingsController, StudentOpeningCalendarController } from './opening-calendar.controller';
import { OpeningCalendarService } from './opening-calendar.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [StudentOpeningCalendarController, OpeningCalendarSettingsController],
  providers: [OpeningCalendarService],
  // Student and portal services ask it whether a date is closed.
  exports: [OpeningCalendarService],
})
export class OpeningCalendarModule {}
