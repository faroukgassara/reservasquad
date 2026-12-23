import { Body, Controller, Get, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Public } from 'src/common/decorator/public.decorator';
import { bodyField, RateLimit, RateLimitGuard } from 'src/common/guards/rate-limit.guard';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { CreateVisitRequestDto } from 'src/dto/growth/visit-request.dto';
import { PublicVisitService } from './public-visit.service';
import { VisitRequestService } from './visit-request.service';

@swagger.ApiTags('public-visit')
@Controller('public/visit')
@Public(true)
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.INTERNAL_SERVER_ERROR, description: 'INTERNAL_SERVER_ERROR' },
)
export class PublicVisitController {
  constructor(
    private readonly visit: PublicVisitService,
    private readonly requests: VisitRequestService,
  ) {}

  @Get()
  @swagger.ApiOperation({ summary: 'Prices, rooms and opening hours for the first-visit page' })
  async view(@Res() res: Response) {
    try {
      const data = await this.visit.view();
      res.setHeader('Cache-Control', 'public, max-age=60');
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('requests')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'visit-request:phone', limit: 5, windowMs: 60 * 60 * 1000, key: bodyField('phone') })
  @swagger.ApiOperation({ summary: 'Someone asks to come for a first visit, or for a room' })
  async ask(@Body() body: CreateVisitRequestDto, @Res() res: Response) {
    try {
      const dto = await validateBody(CreateVisitRequestDto, body ?? {}, res);
      if (!dto) return;
      await this.requests.create(dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data: { received: true } });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
