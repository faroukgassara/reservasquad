import { Module } from '@nestjs/common';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { EmailService } from 'src/common/email/email.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { OpeningCalendarModule } from '../opening-calendar/opening-calendar.module';
import { PublicVisitController } from './public-visit.controller';
import { PublicVisitService } from './public-visit.service';
import { VisitRequestController } from './visit-request.controller';
import { VisitRequestService } from './visit-request.service';

@Module({
  imports: [PrismaModule, OpeningCalendarModule],
  controllers: [VisitRequestController, PublicVisitController],
  providers: [VisitRequestService, PublicVisitService, EmailService, FileUploadService],
})
export class GrowthModule {}
