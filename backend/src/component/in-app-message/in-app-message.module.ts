import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { InAppMessageBackofficeController, StudentMessagesController } from './in-app-message.controller';
import { InAppMessageService } from './in-app-message.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [InAppMessageBackofficeController, StudentMessagesController],
  providers: [InAppMessageService],
})
export class InAppMessageModule {}
