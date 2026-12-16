import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ReviewService } from './review.service';

@Injectable()
export class ReviewCronService {
  private readonly logger = new Logger(ReviewCronService.name);

  constructor(private readonly reviews: ReviewService) {}

  /** From 20:00 to 21:50 Tunis, every 10 minutes: catches late visitors, and a server that was off at 20. */
  @Cron('*/10 20-21 * * *', { name: 'google-review-ask', timeZone: 'Africa/Tunis' })
  async handleTick(): Promise<void> {
    try {
      await this.reviews.askTodaysVisitors();
    } catch (error: unknown) {
      this.logger.error(`Google review questions failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
