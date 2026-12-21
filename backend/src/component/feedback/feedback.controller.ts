import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { ApiPaginationQuery, PaginationQuery } from 'src/common/decorator/pagination-query.decorator';
import { PaginationData } from 'src/common/pagination/types';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { CreateFeedbackDto, FetchFeedbacksDto, UpdateFeedbackDto } from 'src/dto/feedback/feedback.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { FeedbackService } from './feedback.service';

/** Students report a problem (Wi-Fi down, noise, air conditioning…) and follow its status. */
@swagger.ApiTags('student-feedback')
@Controller('student/feedback')
@Roles({ roles: ['STUDENT'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.CREATED, description: 'CREATED' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
  { status: HttpStatus.CONFLICT, description: 'CONFLICT' },
  { status: HttpStatus.TOO_MANY_REQUESTS, description: 'TOO_MANY_REQUESTS' },
)
export class StudentFeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Get()
  @swagger.ApiOperation({ summary: 'My recent reports' })
  async listMine(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.feedbackService.listMine(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post()
  @swagger.ApiOperation({ summary: 'Report a problem, optionally confidential' })
  async create(@Req() req: IRequest, @Body() dto: CreateFeedbackDto, @Res() res: Response) {
    try {
      const data = await this.feedbackService.create(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

/** Admins review student reports and update their status. Anonymous senders are never exposed. */
@swagger.ApiTags('feedback-backoffice')
@Controller('backoffice/feedback')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
)
export class FeedbackBackofficeController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Get('list')
  @swagger.ApiOperation({ summary: 'List reports with status counts' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 20, maxPerPage: 100 })
  async list(
    @Res() res: Response,
    @Query() query: FetchFeedbacksDto,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 20, maxPerPage: 100 }) pagination: PaginationData,
  ) {
    try {
      const data = await this.feedbackService.listForAdmin(query, pagination);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Patch(':id')
  @swagger.ApiOperation({ summary: 'Change a report status and/or the reply shown to the student' })
  async update(
    @Req() req: IRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateFeedbackDto,
    @Res() res: Response,
  ) {
    try {
      const data = await this.feedbackService.updateByAdmin(id, req.user.id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
