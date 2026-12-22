import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { BackupCronService } from './backup.cron';
import { SystemController } from './system.controller';
import { SystemStatusService } from './system-status.service';

@Module({
  imports: [PrismaModule],
  controllers: [SystemController],
  providers: [SystemStatusService, BackupCronService],
})
export class SystemModule {}
