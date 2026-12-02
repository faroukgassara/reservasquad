import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { ApiPaginationQuery, PaginationQuery } from 'src/common/decorator/pagination-query.decorator';
import { PaginationData } from 'src/common/pagination/types';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import {
  CreateInAppMessageDto,
  FetchInAppMessagesDto,
  InAppMessageSearchDto,
} from 'src/dto/in-app-message/in-app-message.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { InAppMessageService } from './in-app-message.service';

/** Messages: admins publish pop-up messages for the student app. */
@swagger.ApiTags('in-app-messages-backoffice')
@Controller('backoffice/in-app-messages')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
export class InAppMessageBackofficeController {
  constructor(private readonly service: InAppMessageService) {}

  @Get('list')
  @swagger.ApiOperation({ summary: 'Messages by tab (LIVE, SCHEDULED, ENDED) with counts' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 20, maxPerPage: 100 })
  async list(
    @Res() res: Response,
    @Query() query: FetchInAppMessagesDto,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 20, maxPerPage: 100 }) pagination: PaginationData,
  ) {
    try {
      const data = await this.service.list(query.tab ?? 'LIVE', pagination);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('audience')
  @swagger.ApiOperation({ summary: 'Student clients matching a search, plus the total' })
  async audience(@Query() query: InAppMessageSearchDto, @Res() res: Response) {
    try {
      const data = await this.service.audience(query.search);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post()
  @swagger.ApiOperation({ summary: 'Publish a message now or schedule it' })
  async create(@Req() req: IRequest, @Body() dto: CreateInAppMessageDto, @Res() res: Response) {
    try {
      const data = await this.service.create(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post(':id/withdraw')
  @swagger.ApiOperation({ summary: 'Remove a live or scheduled message at once' })
  async withdraw(@Req() req: IRequest, @Param('id', new ParseUUIDPipe()) id: string, @Res() res: Response) {
    try {
      const data = await this.service.withdraw(req.user.id, id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

/** The student app asks which messages to show right now. */
@swagger.ApiTags('student-messages')
@Controller('student/messages')
@Roles({ roles: ['STUDENT'] })
@ApiBearerAuth('Authorization')
export class StudentMessagesController {
  constructor(private readonly service: InAppMessageService) {}

  @Get('active')
  @swagger.ApiOperation({ summary: 'Live messages for this student, newest first' })
  async active(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.service.activeFor(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
