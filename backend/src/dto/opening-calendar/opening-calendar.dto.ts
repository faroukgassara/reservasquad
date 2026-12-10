import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsDateString, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { SCHEDULE_COLORS, type ScheduleColor, type WeekHours } from 'src/component/opening-calendar/opening-calendar.rules';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar date "YYYY-MM-DD" that exists (2027-02-31 is refused). */
const DateKey = () => (target: object, key: string) => {
  IsDateString({ strict: true })(target, key);
  Matches(DATE_ONLY, { message: `${key} must be YYYY-MM-DD` })(target, key);
};

export class ScheduleInputDto {
  @ApiProperty({ example: 'Ramadan' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name: string;

  @ApiProperty({ enum: SCHEDULE_COLORS, example: 'sky' })
  @IsIn(SCHEDULE_COLORS)
  color: ScheduleColor;

  @ApiProperty({ description: '7 lists of { opens, closes } ("HH:mm"), Monday first; checked by validateWeek' })
  // The global pipe's implicit conversion would turn the nested { opens, closes } objects into empty arrays.
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.week, { toClassOnly: true })
  @IsArray()
  week: WeekHours;
}

export class ApplyDaysDto {
  @ApiProperty({ example: '2026-12-07' })
  @DateKey()
  from: string;

  @ApiProperty({ example: '2026-12-21' })
  @DateKey()
  to: string;

  @ApiPropertyOptional({ nullable: true, description: 'null puts the dates back on the default schedule' })
  @IsOptional()
  @IsString()
  scheduleId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'Aïd' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  note?: string | null;
}

export class OpeningRangeQueryDto {
  @ApiProperty({ example: '2026-12-01' })
  @DateKey()
  from: string;

  @ApiProperty({ example: '2026-12-31' })
  @DateKey()
  to: string;
}
