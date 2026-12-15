import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { assertValidImageFile, validateImgOnly } from 'src/common/validators/file.validator';
import { FetchNotificationsDto } from 'src/dto/notification/fetchNotifications.dto';
import {
  ApplyStudentPassDto,
  ChangeStudentPasswordDto,
  CreateStudentBuvetteOrderDto,
  RedeemStudentRewardDto,
  StudentLeaderboardQueryDto,
  StudentPointsHistoryQueryDto,
  UpdateStudentProfileDto,
} from 'src/dto/student/student.dto';
import { ClaimPresenceRewardDto } from 'src/dto/student/presence.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { NotificationService } from '../notification/notification.service';
import { StudentPresenceService } from './student-presence.service';
import { StudentService } from './student.service';

@swagger.ApiTags('student-espace')
@Controller('student')
@Roles({ roles: ['STUDENT', 'ADMIN', 'USER'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.FORBIDDEN, description: 'FORBIDDEN' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
  { status: HttpStatus.CONFLICT, description: 'CONFLICT' },
)
export class StudentController {
  constructor(
    private readonly studentService: StudentService,
    private readonly presenceService: StudentPresenceService,
    private readonly notificationService: NotificationService,
  ) {}

  @Get('notifications')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Student notification center (newest first)' })
  async listNotifications(@Req() req: IRequest, @Res() res: Response, @Query() query: FetchNotificationsDto) {
    try {
      const data = await this.notificationService.listStudent(
        req.user.id,
        query.page ?? 1,
        query.perPage ?? 20,
        query.unreadOnly ?? false,
      );
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('notifications/unread-count')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Count unread student notifications' })
  async unreadNotifications(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.notificationService.unreadCountStudent(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('notifications/read-all')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Mark all student notifications as read' })
  async markAllNotificationsRead(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.notificationService.markAllReadStudent(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('notifications/:id/read')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Mark one student notification as read' })
  async markNotificationRead(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    try {
      const data = await this.notificationService.markReadStudent(req.user.id, id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('me')
  @swagger.ApiOperation({ summary: 'Student profile, subscription, points' })
  async me(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.me(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Patch('me')
  @swagger.ApiOperation({ summary: 'Update student profile information' })
  async updateProfile(@Req() req: IRequest, @Body() dto: UpdateStudentProfileDto, @Res() res: Response) {
    try {
      const data = await this.studentService.updateProfile(req.user.id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('me/password')
  @swagger.ApiOperation({ summary: 'Change student password' })
  async changePassword(@Req() req: IRequest, @Body() dto: ChangeStudentPasswordDto, @Res() res: Response) {
    try {
      const data = await this.studentService.changePassword(req.user.id, dto);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('referral')
  @swagger.ApiOperation({ summary: 'My referral code, invited friends and points earned' })
  async myReferral(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.myReferral(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('credit')
  @swagger.ApiOperation({ summary: 'My credit (what I owe): read-only' })
  async myCredit(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.myCredit(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('me/avatar')
  @swagger.ApiOperation({ summary: 'Upload student profile picture' })
  @swagger.ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', validateImgOnly))
  async updateAvatar(
    @Req() req: IRequest,
    @UploadedFile() file: Express.Multer.File,
    @Res() res: Response,
  ) {
    try {
      assertValidImageFile(file);
      const data = await this.studentService.updateAvatar(req.user.id, file);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('enter')
  @swagger.ApiOperation({ summary: 'Reception QR landing state (pass apply)' })
  async enter(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.enter(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('subscription-card')
  @swagger.ApiOperation({ summary: 'Membership QR / card URL' })
  async subscriptionCard(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.subscriptionCard(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('passes')
  @swagger.ApiOperation({ summary: 'Membership / pass products for student espace' })
  async passes(@Res() res: Response) {
    try {
      const data = await this.studentService.listPasses();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('passes/apply')
  @swagger.ApiOperation({ summary: 'Apply for a pass (creates unpaid DRAFT for till)' })
  async applyPass(@Req() req: IRequest, @Body() dto: ApplyStudentPassDto, @Res() res: Response) {
    try {
      const data = await this.studentService.applyPass(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('passes/:id/cancel')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Cancel my pass request, before the till scans it' })
  async cancelPass(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    try {
      const data = await this.studentService.cancelPassRequest(req.user.id, id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('buvette')
  @swagger.ApiOperation({ summary: 'Buvette catalog + unpaid student orders' })
  async buvette(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.getBuvette(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('buvette/orders')
  @swagger.ApiOperation({ summary: 'Place a buvette order (confirmed unpaid sale order for till)' })
  async createBuvetteOrder(
    @Req() req: IRequest,
    @Body() dto: CreateStudentBuvetteOrderDto,
    @Res() res: Response,
  ) {
    try {
      const data = await this.studentService.createBuvetteOrder(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('rewards')
  @swagger.ApiOperation({ summary: 'Rewards catalog (passes + buvette) with points costs' })
  async rewards(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.studentService.getRewards(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('rewards/redeem')
  @swagger.ApiOperation({ summary: 'Redeem points for a pass or buvette item (paid till document)' })
  async redeemReward(@Req() req: IRequest, @Body() dto: RedeemStudentRewardDto, @Res() res: Response) {
    try {
      const data = await this.studentService.redeemReward(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('leaderboard')
  @swagger.ApiOperation({ summary: 'Monthly leaderboard (purchases live; hours later)' })
  async leaderboard(
    @Req() req: IRequest,
    @Res() res: Response,
    @Query() query: StudentLeaderboardQueryDto,
  ) {
    try {
      const data = await this.studentService.leaderboard(req.user.id, query);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('points/history')
  @swagger.ApiOperation({ summary: 'Points ledger history' })
  async pointsHistory(
    @Req() req: IRequest,
    @Res() res: Response,
    @Query() query: StudentPointsHistoryQueryDto,
  ) {
    try {
      const data = await this.studentService.pointsHistory(req.user.id, query);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('presence')
  @swagger.ApiOperation({ summary: 'Présence stamp / monthly / streak progress' })
  async presence(@Req() req: IRequest, @Res() res: Response) {
    try {
      const client = await this.studentService.clientOf(req.user.id);
      if (!client) {
        return res.status(HttpStatus.OK).json({
          statusCode: HttpStatus.OK,
          data: { enabled: false, totalDays: 0, monthlyDays: 0, currentStreak: 0, stamp: { tiers: [] }, monthly: { tiers: [] }, streak: { tiers: [] } },
        });
      }
      const data = await this.presenceService.getSummary(client.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('presence/claim')
  @swagger.ApiOperation({ summary: 'Claim a présence reward tier' })
  async claimPresence(@Req() req: IRequest, @Body() dto: ClaimPresenceRewardDto, @Res() res: Response) {
    try {
      const client = await this.studentService.clientOf(req.user.id);
      if (!client) {
        return res.status(HttpStatus.FORBIDDEN).json({ statusCode: HttpStatus.FORBIDDEN, message: 'No client linked' });
      }
      const data = await this.presenceService.claim(req.user.id, client.id, client.name, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
