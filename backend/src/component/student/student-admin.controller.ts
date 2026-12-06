import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import * as swagger from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from 'src/common/decorator/roles.decorator';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { ListStudentSpaceDto, SetStudentPointsDto, SetStudentStatusDto } from 'src/dto/student/student-admin.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { StudentAdminService } from './student-admin.service';

@swagger.ApiTags('student-space-admin')
@Controller('backoffice/espace')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.FORBIDDEN, description: 'FORBIDDEN' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
)
export class StudentAdminController {
  constructor(private readonly studentAdminService: StudentAdminService) {}

  @Get('summary')
  @swagger.ApiOperation({ summary: 'Student space totals: accounts and points' })
  async summary(@Res() res: Response) {
    try {
      const data = await this.studentAdminService.summary();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('students')
  @swagger.ApiOperation({ summary: 'Student accounts with their points' })
  async list(@Res() res: Response, @Query() query: ListStudentSpaceDto) {
    try {
      const data = await this.studentAdminService.list(query);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('students/:id')
  @swagger.ApiOperation({ summary: 'One student: points, presence, subscription, history' })
  async getOne(@Res() res: Response, @Param('id', new ParseUUIDPipe()) id: string) {
    try {
      const data = await this.studentAdminService.getById(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Patch('students/:id/status')
  @swagger.ApiOperation({ summary: 'Activate or deactivate a student account' })
  async setStatus(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetStudentStatusDto,
  ) {
    try {
      const data = await this.studentAdminService.setStatus(id, dto.status, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('students/:id/points')
  @swagger.ApiOperation({ summary: 'Set a student points balance and record why' })
  async setPoints(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetStudentPointsDto,
  ) {
    try {
      const data = await this.studentAdminService.setPoints(id, dto.balance, dto.note, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
