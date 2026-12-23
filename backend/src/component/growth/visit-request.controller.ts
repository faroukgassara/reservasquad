import { Body, Controller, Get, HttpStatus, Param, Post, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { VisitRequestStatusDto } from 'src/dto/growth/visit-request.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { VisitRequestService } from './visit-request.service';

@swagger.ApiTags('growth')
@Controller('backoffice/growth/visits')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
export class VisitRequestController {
  constructor(private readonly requests: VisitRequestService) {}

  @Get()
  @swagger.ApiOperation({ summary: 'Requests from the public page, with the customers they became' })
  async list(@Res() res: Response) {
    try {
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data: await this.requests.list() });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('waiting')
  @swagger.ApiOperation({ summary: 'How many requests wait for a first answer, and when the newest arrived' })
  async waiting(@Res() res: Response) {
    try {
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data: await this.requests.waiting() });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post(':id/status')
  @swagger.ApiOperation({ summary: 'Contacted, came, or will not come' })
  async setStatus(@Param('id') id: string, @Req() req: IRequest, @Res() res: Response, @Body() body: VisitRequestStatusDto) {
    try {
      const dto = await validateBody(VisitRequestStatusDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.requests.setStatus(id, dto, req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
