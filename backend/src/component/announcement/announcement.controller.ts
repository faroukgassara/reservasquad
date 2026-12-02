import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { ApiPaginationQuery, PaginationQuery } from 'src/common/decorator/pagination-query.decorator';
import { PaginationData } from 'src/common/pagination/types';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import {
  AnnouncementAudienceDto,
  AnnouncementSearchDto,
  SendAnnouncementDto,
  TestAnnouncementDto,
} from 'src/dto/announcement/announcement.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { AnnouncementService } from './announcement.service';

/** Annonces: admins send short push notifications to all reachable clients or chosen ones. */
@swagger.ApiTags('announcements-backoffice')
@Controller('backoffice/announcements')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.SERVICE_UNAVAILABLE, description: 'Push not configured' },
)
export class AnnouncementController {
  constructor(private readonly announcementService: AnnouncementService) {}

  @Get('list')
  @swagger.ApiOperation({ summary: 'Announcements sent, newest first' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 20, maxPerPage: 100 })
  async list(
    @Res() res: Response,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 20, maxPerPage: 100 }) pagination: PaginationData,
  ) {
    try {
      const data = await this.announcementService.list(pagination);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('scheduled')
  @swagger.ApiOperation({ summary: 'Planned announcements not sent yet, soonest first' })
  async scheduled(@Res() res: Response) {
    try {
      const data = await this.announcementService.listScheduled();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post(':id/cancel')
  @swagger.ApiOperation({ summary: 'Cancel a planned announcement before it goes out' })
  async cancel(@Req() req: IRequest, @Param('id', new ParseUUIDPipe()) id: string, @Res() res: Response) {
    try {
      const data = await this.announcementService.cancel(req.user.id, id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('audience')
  @swagger.ApiOperation({ summary: 'Reachable totals and clients matching a search' })
  async audience(@Query() query: AnnouncementSearchDto, @Res() res: Response) {
    try {
      const data = await this.announcementService.audience(query.search);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('reach')
  @swagger.ApiOperation({ summary: 'How many clients and phones an audience reaches now' })
  async reach(@Body() dto: AnnouncementAudienceDto, @Res() res: Response) {
    try {
      const data = await this.announcementService.reach(dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('test')
  @swagger.ApiOperation({ summary: "Send the announcement to the admin's own phones" })
  async test(@Req() req: IRequest, @Body() dto: TestAnnouncementDto, @Res() res: Response) {
    try {
      const data = await this.announcementService.test(req.user.id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post()
  @swagger.ApiOperation({ summary: 'Send the announcement and record it' })
  async send(@Req() req: IRequest, @Body() dto: SendAnnouncementDto, @Res() res: Response) {
    try {
      const data = await this.announcementService.send(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
