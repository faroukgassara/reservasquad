import { Logger, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { scheduledJobsEnabled } from './common/env/scheduled-jobs';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { env } from './common/env/env';
import { AppService } from './app.service';
import { AuthModule } from './component/auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { APP_GUARD } from '@nestjs/core';
import { RolesGuard } from './common/guards/roles.guard';
import { UserModule } from './component/user/user.module';
import { RoomModule } from './component/room/room.module';
import { ProfessorModule } from './component/professor/professor.module';
import { ReservationModule } from './component/reservation/reservation.module';
import { DailyIncomeModule } from './component/dailyIncome/daily-income.module';
import { AuditModule } from './component/audit/audit.module';
import { CreditModule } from './component/credit/credit.module';
import { PosModule } from './component/pos/pos.module';
import { AnalyticsModule } from './component/analytics/analytics.module';
import { NewsletterModule } from './component/newsletter/newsletter.module';
import { NotificationModule } from './component/notification/notification.module';
import { PortalModule } from './component/portal/portal.module';
import { OpeningCalendarModule } from './component/opening-calendar/opening-calendar.module';
import { StudentModule } from './component/student/student.module';
import { StudentGameModule } from './component/student-game/student-game.module';
import { StoryModule } from './component/story/story.module';
import { MessageModule } from './component/message/message.module';
import { FeedbackModule } from './component/feedback/feedback.module';
import { ReviewModule } from './component/review/review.module';
import { SystemModule } from './component/system/system.module';
import { PushModule } from './component/push/push.module';
import { AnnouncementModule } from './component/announcement/announcement.module';
import { InAppMessageModule } from './component/in-app-message/in-app-message.module';
import { GrowthModule } from './component/growth/growth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [env],
      envFilePath: '.env',
    }),
    // After ConfigModule, which loads .env.
    ...(scheduledJobsEnabled() ? [ScheduleModule.forRoot()] : []),
    PrismaModule,
    AuthModule,
    UserModule,
    RoomModule,
    ProfessorModule,
    ReservationModule,
    DailyIncomeModule,
    AuditModule,
    CreditModule,
    PosModule,
    AnalyticsModule,
    NewsletterModule,
    NotificationModule,
    PortalModule,
    OpeningCalendarModule,
    StudentModule,
    StudentGameModule,
    StoryModule,
    MessageModule,
    FeedbackModule,
    ReviewModule,
    SystemModule,
    PushModule,
    AnnouncementModule,
    InAppMessageModule,
    GrowthModule,
  ],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {
  constructor() {
    if (scheduledJobsEnabled()) return;
    new Logger('ScheduledJobs').warn(
      'Scheduled jobs are OFF: no reminders, scheduled notifications or newsletter resume. Set SCHEDULED_JOBS=on to run them.',
    );
  }
}
