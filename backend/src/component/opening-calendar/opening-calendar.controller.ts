import { Body, Controller, Delete, Get, HttpStatus, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { ApplyDaysDto, OpeningRangeQueryDto, ScheduleInputDto } from 'src/dto/opening-calendar/opening-calendar.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { OpeningCalendarService } from './opening-calendar.service';

@swagger.ApiTags('student-opening-calendar')
@Controller('student/opening-calendar')
@ApiBearerAuth('Authorization')
@openApiResponse({ status: HttpStatus.OK, description: 'OK' })
export class StudentOpeningCalendarController {
  constructor(private readonly calendar: OpeningCalendarService) {}

  @Get()
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: "Today's hours, the current period, the next change and the dates of a range" })
  async view(@Res() res: Response, @Query() query: OpeningRangeQueryDto) {
    try {
      const data = await this.calendar.studentCalendar(query.from, query.to);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

@swagger.ApiTags('opening-calendar')
@Controller('backoffice/pos/opening-calendar')
@ApiBearerAuth('Authorization')
@openApiResponse({ status: HttpStatus.OK, description: 'OK' })
export class OpeningCalendarSettingsController {
  constructor(private readonly calendar: OpeningCalendarService) {}

  @Get('schedules')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Schedules, default first (created on first use)' })
  async schedules(@Res() res: Response) {
    try {
      const data = await this.calendar.listSchedules();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('schedules')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Create a schedule' })
  async create(@Req() req: IRequest, @Res() res: Response, @Body() body: ScheduleInputDto) {
    try {
      const dto = await validateBody(ScheduleInputDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.calendar.createSchedule(dto, req.user.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Put('schedules/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Rename, recolor or change the hours of a schedule' })
  async update(@Req() req: IRequest, @Res() res: Response, @Param('id') id: string, @Body() body: ScheduleInputDto) {
    try {
      const dto = await validateBody(ScheduleInputDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.calendar.updateSchedule(id, dto, req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('schedules/:id/days-count')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'How many dates use this schedule (shown before deleting it)' })
  async daysCount(@Res() res: Response, @Param('id') id: string) {
    try {
      const count = await this.calendar.countScheduleDays(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data: { count } });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('schedules/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Delete a schedule; its dates go back to the default' })
  async remove(@Req() req: IRequest, @Res() res: Response, @Param('id') id: string) {
    try {
      const data = await this.calendar.deleteSchedule(id, req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('days')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Colored dates of a range and bookings per date' })
  async days(@Res() res: Response, @Query() query: OpeningRangeQueryDto) {
    try {
      const data = await this.calendar.getDays(query.from, query.to);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Put('days')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Color a range of dates with a schedule, or put them back to the default' })
  async apply(@Req() req: IRequest, @Res() res: Response, @Body() body: ApplyDaysDto) {
    try {
      const dto = await validateBody(ApplyDaysDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.calendar.applyDays(
        { from: dto.from, to: dto.to, scheduleId: dto.scheduleId ?? null, note: dto.note ?? null },
        req.user.id,
      );
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
