import { Module } from '@nestjs/common';
import { ProfessorService } from './professor.service';
import { ProfessorBackofficeController } from './professor-backoffice.controller';
import { ProfessorPortalController } from './professor-portal.controller';
import { ProfessorPortalService } from './professor-portal.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ProfessorBackofficeController, ProfessorPortalController],
  providers: [ProfessorService, ProfessorPortalService],
  exports: [ProfessorService],
})
export class ProfessorModule {}
