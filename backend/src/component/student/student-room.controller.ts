import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { validateBody } from 'src/component/pos/pos.utils';
import { BookRoomDto, RoomSlotsQueryDto } from 'src/dto/student/room.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { StudentRoomService } from './student-room.service';

@swagger.ApiTags('student-rooms')
@Controller('student/rooms')
@ApiBearerAuth('Authorization')
export class StudentRoomController {
  constructor(private readonly roomService: StudentRoomService) {}

  @Get()
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Rooms students can book, and my bookings' })
  async overview(@Req() req: IRequest, @Res() res: Response) {
    try {
      const data = await this.roomService.overview(req.user.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get(':id/slots')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Hours of one day, free or taken' })
  async slots(@Res() res: Response, @Param('id', ParseUUIDPipe) id: string, @Query() query: RoomSlotsQueryDto) {
    try {
      const dto = await validateBody(RoomSlotsQueryDto, query, res);
      if (!dto) return;
      const data = await this.roomService.slots(id, dto.date);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('book')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Order and reserve a room at once' })
  async book(@Req() req: IRequest, @Res() res: Response, @Body() body: BookRoomDto) {
    try {
      const dto = await validateBody(BookRoomDto, body, res);
      if (!dto) return;
      const data = await this.roomService.book(req.user.id, dto);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('bookings/:id/cancel')
  @Roles({ roles: ['STUDENT'] })
  @swagger.ApiOperation({ summary: 'Cancel my unpaid booking' })
  async cancel(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    try {
      const data = await this.roomService.cancel(req.user.id, id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
