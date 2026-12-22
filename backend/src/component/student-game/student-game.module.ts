import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { StudentGameController } from './student-game.controller';
import { StudentGameService } from './student-game.service';

@Module({
  imports: [PrismaModule],
  controllers: [StudentGameController],
  providers: [StudentGameService],
})
export class StudentGameModule {}
