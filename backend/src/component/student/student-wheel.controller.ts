import { Body, Controller, Get, HttpStatus, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiPaginationQuery, PaginationQuery } from 'src/common/decorator/pagination-query.decorator';
import { PaginationData } from 'src/common/pagination/types';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { SpinWheelDto, UpdateWheelSettingsDto, WheelHistoryQueryDto } from 'src/dto/student/wheel.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { StudentWheelService } from './student-wheel.service';

@swagger.ApiTags('student-wheel')
@Controller('student/wheel')
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.CONFLICT, description: 'CONFLICT' },
)
export class StudentWheelController {
  constructor(private readonly wheelService: StudentWheelService) {}

  @Get()
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Wheel slices, free spins left and balance' })
  async state(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.wheelService.getState(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('spin')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Spin the wheel once' })
  async spin(@Req() req: IRequest, @Res() res: Response, @Body() body: SpinWheelDto) {
    try {
      const dto = await validateBody(SpinWheelDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.wheelService.spin(req.user.id, dto.pay === true);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

@swagger.ApiTags('wheel-settings')
@Controller('backoffice/pos/wheel-settings')
@ApiBearerAuth('Authorization')
export class WheelSettingsController {
  constructor(private readonly wheelService: StudentWheelService) {}

  @Get()
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Get the wheel settings (admin)' })
  async get(@Res() res: Response) {
    try {
      const data = await this.wheelService.getSettings();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('history')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Every spin: who, what they won, whether it was collected (admin)' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
  async history(
    @Res() res: Response,
    @Query() query: WheelHistoryQueryDto,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 }) pagination: PaginationData,
  ) {
    try {
      const data = await this.wheelService.history(pagination, query);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Put()
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Update the wheel settings (admin)' })
  async update(@Req() req: IRequest, @Res() res: Response, @Body() body: UpdateWheelSettingsDto) {
    try {
      const dto = await validateBody(UpdateWheelSettingsDto, body, res);
      if (!dto) return;
      const data = await this.wheelService.updateSettings(dto, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
