import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { PushModule } from '../push/push.module';
import { ReviewBackofficeController, StudentReviewController } from './review.controller';
import { ReviewCronService } from './review.cron';
import { ReviewService } from './review.service';

@Module({
  imports: [PrismaModule, PushModule],
  controllers: [StudentReviewController, ReviewBackofficeController],
  providers: [ReviewService, ReviewCronService],
})
export class ReviewModule {}
