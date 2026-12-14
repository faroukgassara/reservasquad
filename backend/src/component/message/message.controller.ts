import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import * as swagger from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { AcceptMessagesDto, ReadMessagesDto, ReportMessageDto, SendMessageDto } from 'src/dto/message/message.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { MessageService } from './message.service';

@swagger.ApiTags('student-conversations')
@Controller('student/conversations')
@Roles({ roles: ['STUDENT'] })
@swagger.ApiBearerAuth('Authorization')
export class MessageController {
  constructor(private readonly messages: MessageService) {}

  @Get()
  @swagger.ApiOperation({ summary: 'My conversations' })
  overview(@Req() req: IRequest, @Res() res: Response) {
    return this.answer(res, () => this.messages.overview(req.user.id));
  }

  @Get('unread')
  unread(@Req() req: IRequest, @Res() res: Response) {
    return this.answer(res, () => this.messages.unread(req.user.id));
  }

  @Post('settings')
  @swagger.ApiOperation({ summary: 'Let students write to me, or not' })
  async settings(@Req() req: IRequest, @Res() res: Response, @Body() body: AcceptMessagesDto) {
    const dto = await validateBody(AcceptMessagesDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.setAccepts(req.user.id, dto.accepts));
  }

  @Post('blocks/:id/remove')
  unblock(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.messages.unblock(req.user.id, id));
  }

  @Get('stories/:storyId')
  @swagger.ApiOperation({ summary: 'Can I write to the author of this story?' })
  check(@Req() req: IRequest, @Res() res: Response, @Param('storyId', ParseUUIDPipe) storyId: string) {
    return this.answer(res, () => this.messages.check(req.user.id, storyId));
  }

  @Post('stories/:storyId')
  @swagger.ApiOperation({ summary: 'Write to the author of a story' })
  async reply(@Req() req: IRequest, @Res() res: Response, @Param('storyId', ParseUUIDPipe) storyId: string, @Body() body: SendMessageDto) {
    const dto = await validateBody(SendMessageDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.reply(req.user.id, storyId, dto.text));
  }

  @Get(':id')
  thread(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('before', new ParseUUIDPipe({ optional: true })) before?: string,
  ) {
    return this.answer(res, () => this.messages.thread(req.user.id, id, before));
  }

  @Post(':id')
  async send(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string, @Body() body: SendMessageDto) {
    const dto = await validateBody(SendMessageDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.send(req.user.id, id, dto.text));
  }

  @Post(':id/read')
  async read(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReadMessagesDto) {
    const dto = await validateBody(ReadMessagesDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.read(req.user.id, id, dto.messageId));
  }

  @Post(':id/accept')
  accept(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.messages.accept(req.user.id, id));
  }

  @Post(':id/decline')
  decline(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.messages.decline(req.user.id, id));
  }

  @Post(':id/block')
  block(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.messages.block(req.user.id, id));
  }

  @Post(':id/report')
  async report(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReportMessageDto) {
    const dto = await validateBody(ReportMessageDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.messages.report(req.user.id, id, dto.messageId, dto.reason));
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
