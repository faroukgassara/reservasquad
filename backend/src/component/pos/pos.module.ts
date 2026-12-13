import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { AuditModule } from '../audit/audit.module';
import { EmailModule } from 'src/common/email/email.module';
import { DailyIncomeModule } from '../dailyIncome/daily-income.module';
import { PosCatalogController } from './pos-catalog.controller';
import { PosCatalogService } from './pos-catalog.service';
import { PosProductStatsService } from './pos-product-stats.service';
import { PosSessionController } from './pos-session.controller';
import { PosSessionService } from './pos-session.service';
import { PosOrderController } from './pos-order.controller';
import { PosOrderService } from './pos-order.service';
import { PosSaleOrderController } from './pos-sale-order.controller';
import { PosSaleOrderService } from './pos-sale-order.service';
import { PosInvoiceController } from './pos-invoice.controller';
import { PosInvoiceService } from './pos-invoice.service';
import { PosReportController } from './pos-report.controller';
import { PosReportService } from './pos-report.service';
import { PosSubscriptionController } from './pos-subscription.controller';
import { PosSubscriptionCardController } from './pos-subscription-card.controller';
import { PosMenuController } from './pos-menu.controller';
import { PosPresenceController } from './pos-presence.controller';
import { PosSettingsController } from './pos-settings.controller';
import { PosSubscriptionService } from './pos-subscription.service';
import { SubscriptionReminderCronService } from './subscription-reminder.cron';
import { NotificationModule } from '../notification/notification.module';
import { StudentModule } from '../student/student.module';
import { PushModule } from '../push/push.module';

@Module({
  imports: [PrismaModule, AuditModule, DailyIncomeModule, EmailModule, StudentModule, NotificationModule, PushModule],
  controllers: [
    PosCatalogController,
    PosSessionController,
    PosOrderController,
    PosSaleOrderController,
    PosInvoiceController,
    PosReportController,
    PosSubscriptionController,
    PosSubscriptionCardController,
    PosMenuController,
    PosSettingsController,
    PosPresenceController,
  ],
  providers: [
    PosCatalogService,
    PosProductStatsService,
    PosSessionService,
    PosOrderService,
    PosSaleOrderService,
    PosInvoiceService,
    PosReportService,
    PosSubscriptionService,
    SubscriptionReminderCronService,
    FileUploadService,
  ],
})
export class PosModule {}
