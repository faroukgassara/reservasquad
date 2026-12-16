import { Controller, Get, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { IRequest } from 'src/interface/request/request.interface';
import { ReviewService } from './review.service';

@swagger.ApiTags('student-review')
@Controller('student/review')
@Roles({ roles: ['STUDENT'] })
@ApiBearerAuth('Authorization')
export class StudentReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Get()
  @swagger.ApiOperation({ summary: 'Whether to ask me for a Google review' })
  async status(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.reviewService.status(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('opened')
  @swagger.ApiOperation({ summary: 'I opened the Google review page' })
  async opened(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.reviewService.opened(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('dismissed')
  @swagger.ApiOperation({ summary: 'Not now' })
  async dismissed(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.reviewService.dismissed(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

@swagger.ApiTags('review-backoffice')
@Controller('backoffice/reviews')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
export class ReviewBackofficeController {
  constructor(private readonly reviewService: ReviewService) {}

  @Get('stats')
  @swagger.ApiOperation({ summary: 'Students asked for a Google review, and students who opened Google' })
  async stats(@Res() res: Response) {
    try {
      const data = await this.reviewService.stats();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
