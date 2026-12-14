import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Req, Res } from '@nestjs/common';
import * as swagger from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { MessageSettingsDto } from 'src/dto/message/message.dto';
import { BlockStoryAuthorDto } from 'src/dto/story/story.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { MessageAdminService } from './message-admin.service';

@swagger.ApiTags('messages-admin')
@Controller('backoffice/espace/messages')
@Roles({ roles: ['ADMIN'] })
@swagger.ApiBearerAuth('Authorization')
export class MessageAdminController {
  constructor(private readonly messages: MessageAdminService) {}

  @Get('summary')
  summary(@Res() res: Response) {
    return this.answer(res, () => this.messages.summary());
  }

  @Patch('settings')
  async settings(@Req() req: IRequest, @Res() res: Response, @Body() body: MessageSettingsDto) {
    const dto = await validateBody(MessageSettingsDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.updateSettings(dto, req.user.id));
  }

  @Get('reports')
  @swagger.ApiOperation({ summary: 'Open reports, without the words' })
  reports(@Res() res: Response) {
    return this.answer(res, () => this.messages.reports());
  }

  @Post('reports/:id/open')
  @swagger.ApiOperation({ summary: 'Read the reported message and the ten before it; kept in the activity log' })
  openReport(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.messages.openReport(id, req.user.id));
  }

  @Post('reports/:id/close')
  closeReport(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.messages.closeReport(id, req.user.id));
  }

  @Patch('authors/:clientId')
  @swagger.ApiOperation({ summary: 'Stop a student from writing messages, or let them write again' })
  async block(@Req() req: IRequest, @Res() res: Response, @Param('clientId', ParseUUIDPipe) clientId: string, @Body() body: BlockStoryAuthorDto) {
    const dto = await validateBody(BlockStoryAuthorDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.setBlocked(clientId, dto.blocked, req.user.id));
  }

  private async answer(res: Response, run: () => Promise<unknown>) {
    try {
      const data = (await run()) ?? null;
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
