import { Body, Controller, Get, HttpStatus, Put, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth } from '@nestjs/swagger';
import * as swagger from '@nestjs/swagger';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { UpdatePresenceRewardSettingsDto } from 'src/dto/student/presence.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { validateBody } from 'src/component/pos/pos.utils';
import { StudentPresenceService } from './student-presence.service';

@swagger.ApiTags('presence-rewards-settings')
@Controller('backoffice/pos/presence-rewards')
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
)
export class PresenceRewardsSettingsController {
  constructor(private readonly presenceService: StudentPresenceService) {}

  @Get()
  @Roles({ roles: ['ADMIN', 'USER'] })
  @swagger.ApiOperation({ summary: 'Get présence reward settings (admin)' })
  async get(@Res() res: Response) {
    try {
      const data = await this.presenceService.getSettings();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Put()
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Update présence reward settings (admin)' })
  async update(@Res() res: Response, @Req() req: IRequest, @Body() body: UpdatePresenceRewardSettingsDto) {
    try {
      const dto = await validateBody(UpdatePresenceRewardSettingsDto, body, res);
      if (!dto) return;
      const data = await this.presenceService.updateSettings(dto, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
