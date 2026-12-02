import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { SubscribePushDto, UnsubscribePushDto } from 'src/dto/push/push.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { PushService } from './push.service';

/** A signed-in user turns notifications on or off for the device they are using. */
@swagger.ApiTags('push')
@Controller('student/push')
@Roles({ roles: ['STUDENT', 'ADMIN', 'USER'] })
@ApiBearerAuth('Authorization')
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Get('public-key')
  @swagger.ApiOperation({ summary: 'VAPID public key the browser needs to subscribe (null when push is off)' })
  publicKey(@Res() res: Response) {
    return res
      .status(HttpStatus.OK)
      .json({ statusCode: HttpStatus.OK, data: { publicKey: this.pushService.getPublicKey() } });
  }

  @Post('subscribe')
  @swagger.ApiOperation({ summary: 'Save this device so it can receive push notifications' })
  async subscribe(@Req() req: IRequest, @Body() dto: SubscribePushDto, @Res() res: Response) {
    try {
      const data = await this.pushService.subscribe(req.user.id, dto, req.headers['user-agent']);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('unsubscribe')
  @swagger.ApiOperation({ summary: 'Stop push notifications on this device' })
  async unsubscribe(@Req() req: IRequest, @Body() dto: UnsubscribePushDto, @Res() res: Response) {
    try {
      const data = await this.pushService.unsubscribe(req.user.id, dto.endpoint);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

/** Admins send a test push to a customer's devices (to check the setup on a real server). */
@swagger.ApiTags('push-backoffice')
@Controller('backoffice/push')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
export class PushBackofficeController {
  constructor(private readonly pushService: PushService) {}

  @Post('clients/:clientId/test')
  @swagger.ApiOperation({ summary: 'Send a test notification to the account linked to this client' })
  async testClient(@Param('clientId', new ParseUUIDPipe()) clientId: string, @Res() res: Response) {
    try {
      const data = await this.pushService.sendTestToClient(clientId);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
