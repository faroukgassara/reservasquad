import { Body, Controller, Get, HttpStatus, Param, Post, Res, UseGuards } from '@nestjs/common';
import { RateLimit, RateLimitGuard, routeParam } from 'src/common/guards/rate-limit.guard';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { Public } from 'src/common/decorator/public.decorator';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { CompleteEspaceJoinDto } from 'src/dto/student/student.dto';
import { StudentService } from './student.service';

@swagger.ApiTags('student-join')
@Controller('student/join')
@Public(true)
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.CREATED, description: 'CREATED' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
  { status: HttpStatus.CONFLICT, description: 'CONFLICT' },
)
export class StudentJoinController {
  constructor(private readonly studentService: StudentService) {}

  @Get(':token')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'join:info', limit: 60, windowMs: 60 * 60 * 1000, key: routeParam('token') })
  @swagger.ApiOperation({ summary: 'Public join info for a client espace QR' })
  async info(@Param('token') token: string, @Res() res: Response) {
    try {
      const data = await this.studentService.getJoinInfo(token);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post(':token/complete')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'join:complete', limit: 10, windowMs: 60 * 60 * 1000, key: routeParam('token') })
  @swagger.ApiOperation({ summary: 'Complete profile / activate from client espace QR' })
  @swagger.ApiBody({ type: CompleteEspaceJoinDto })
  async complete(
    @Param('token') token: string,
    @Body() body: CompleteEspaceJoinDto,
    @Res() res: Response,
  ) {
    try {
      const data = await this.studentService.completeJoin(token, body);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post(':token/resend-activation')
  // Each call sends an email to the account owner: keep it to a handful per hour.
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'join:resend', limit: 3, windowMs: 60 * 60 * 1000, key: routeParam('token') })
  @swagger.ApiOperation({ summary: 'Re-send the activation email of a registered, never-activated account' })
  async resendActivation(@Param('token') token: string, @Res() res: Response) {
    try {
      const data = await this.studentService.resendJoinActivation(token);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
