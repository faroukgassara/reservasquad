import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import * as swagger from '@nestjs/swagger';
import { Response } from 'express';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { StudentPresenceService } from '../student/student-presence.service';

@swagger.ApiTags('pos-presence')
@Controller('backoffice/pos/presence')
@Roles({ roles: ['ADMIN', 'USER'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.FORBIDDEN, description: 'FORBIDDEN' },
)
export class PosPresenceController {
  constructor(private readonly presenceService: StudentPresenceService) {}

  @Get()
  @swagger.ApiOperation({ summary: 'Who checked in at the centre today' })
  async today(@Res() res: Response) {
    try {
      const data = await this.presenceService.listPresentToday();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
