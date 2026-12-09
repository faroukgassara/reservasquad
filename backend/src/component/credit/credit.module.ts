import { Module } from '@nestjs/common';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { CreditService } from './credit.service';
import { CreditBackofficeController } from './credit-backoffice.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [CreditBackofficeController],
  providers: [CreditService, FileUploadService],
})
export class CreditModule {}
