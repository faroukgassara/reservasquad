import { OpeningCalendarModule } from '../opening-calendar/opening-calendar.module';
import { Module } from '@nestjs/common';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { AuthModule } from '../auth/auth.module';
import { PushModule } from '../push/push.module';
import { DemiJourNudgeCronService } from './demi-jour-nudge.cron';
import { DemiJourNudgeService } from './demi-jour-nudge.service';
import { PassEndingCronService } from './pass-ending.cron';
import { PassEndingService } from './pass-ending.service';
import { PresenceRewardsSettingsController } from './presence-rewards-settings.controller';
import { StudentAdminController } from './student-admin.controller';
import { StudentAdminService } from './student-admin.service';
import { StudentController } from './student.controller';
import { StudentJoinController } from './student-join.controller';
import { StudentPointsService } from './student-points.service';
import { StudentPresenceService } from './student-presence.service';
import { StudentWheelController, WheelSettingsController } from './student-wheel.controller';
import { StudentWheelService } from './student-wheel.service';
import { StudentRoomController } from './student-room.controller';
import { StudentRoomService } from './student-room.service';
import { StudentService } from './student.service';

@Module({
  imports: [PrismaModule, NotificationModule, AuthModule, PushModule, AuditModule, OpeningCalendarModule],
  controllers: [StudentController, StudentJoinController, PresenceRewardsSettingsController, StudentAdminController, StudentWheelController, WheelSettingsController, StudentRoomController],
  providers: [
    StudentService,
    StudentAdminService,
    StudentPointsService,
    StudentPresenceService,
    StudentWheelService,
    StudentRoomService,
    FileUploadService,
    DemiJourNudgeService,
    DemiJourNudgeCronService,
    PassEndingService,
    PassEndingCronService,
  ],
  exports: [StudentPointsService, StudentPresenceService],
})
export class StudentModule {}
