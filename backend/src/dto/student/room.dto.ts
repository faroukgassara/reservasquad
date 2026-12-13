import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsUUID, Matches, Max, Min } from 'class-validator';
import { ROOM_MAX_HOURS } from 'src/component/student/student-room.rules';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class RoomSlotsQueryDto {
  @ApiProperty({ example: '2026-12-18', description: 'Tunis day' })
  @Matches(DAY)
  date: string;
}

export class BookRoomDto {
  @ApiProperty()
  @IsUUID()
  roomId: string;

  @ApiProperty({ example: '2026-12-18', description: 'Tunis day the hours were chosen on' })
  @Matches(DAY)
  date: string;

  @ApiProperty({ example: '2026-12-18T13:00:00.000Z' })
  @IsDateString()
  startAt: string;

  @ApiProperty({ example: 2, description: 'Hours in a row' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ROOM_MAX_HOURS)
  hours: number;
}
