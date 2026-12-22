import { Body, Controller, Get, HttpStatus, Param, ParseEnumPipe, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Response } from 'express';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { AnswerOralDto, FinishGameDto, OralHelpDto } from 'src/dto/student/game.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { RankedGame } from './rank.rules';
import { StudentGameService } from './student-game.service';

@swagger.ApiTags('student-games')
@Controller('student/games')
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
  { status: HttpStatus.CONFLICT, description: 'CONFLICT' },
)
export class StudentGameController {
  constructor(private readonly games: StudentGameService) {}

  @Get()
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Record, points and rank in each game' })
  async overview(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.games.overview(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get(':game/rankings')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Rankings of the week and of all time in one game: the first ten, and my place' })
  async rankings(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('game', new ParseEnumPipe(RankedGame)) game: RankedGame,
  ) {
    try {
      const data = await this.games.rankings(req.user.id, game);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post(':game/runs')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Start a game' })
  async start(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('game', new ParseEnumPipe(RankedGame)) game: RankedGame,
  ) {
    try {
      const data = await this.games.start(req.user.id, game);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('runs/:id/finish')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'End a tower: the server counts the points from the taps' })
  async finish(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: FinishGameDto,
  ) {
    try {
      const dto = await validateBody(FinishGameDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.games.finish(req.user.id, id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('runs/:id/answer')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Answer the question of a grand oral' })
  async answer(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: AnswerOralDto,
  ) {
    try {
      const dto = await validateBody(AnswerOralDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.games.answer(req.user.id, id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('runs/:id/help')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Use a help of the grand oral (each one once)' })
  async help(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: OralHelpDto,
  ) {
    try {
      const dto = await validateBody(OralHelpDto, body ?? {}, res);
      if (!dto) return;
      const data = await this.games.help(req.user.id, id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
