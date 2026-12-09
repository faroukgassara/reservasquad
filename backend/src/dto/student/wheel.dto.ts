import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { WHEEL_MAX_SLICES, WHEEL_PRIZE_KINDS, type WheelPrizeKind } from 'src/component/student/student-wheel.rules';

export class WheelSliceDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  key: string;

  @ApiProperty({ example: 'Café offert' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  label: string;

  @ApiProperty({ enum: WHEEL_PRIZE_KINDS })
  @IsIn(WHEEL_PRIZE_KINDS)
  kind: WheelPrizeKind;

  @ApiProperty({ example: 12.5 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(100)
  percent: number;

  @ApiPropertyOptional()
  @ValidateIf((slice: WheelSliceDto) => slice.kind === 'points')
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100000)
  points?: number;

  @ApiPropertyOptional()
  @ValidateIf((slice: WheelSliceDto) => slice.kind === 'buvette' || slice.kind === 'pass')
  @IsUUID()
  productId?: string;
}

export class UpdateWheelSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ example: 3 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  freeSpins: number;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100000)
  spinCost: number;

  @ApiProperty({ type: [WheelSliceDto] })
  @IsArray()
  @ArrayMaxSize(WHEEL_MAX_SLICES)
  @ValidateNested({ each: true })
  @Type(() => WheelSliceDto)
  slices: WheelSliceDto[];
}

export class WheelHistoryQueryDto {
  @ApiPropertyOptional({ description: 'Student name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: WHEEL_PRIZE_KINDS })
  @IsOptional()
  @IsIn(WHEEL_PRIZE_KINDS)
  prizeKind?: WheelPrizeKind;

  @ApiPropertyOptional({ enum: ['won', 'lost'], description: 'Won = anything but "nothing"' })
  @IsOptional()
  @IsIn(['won', 'lost'])
  result?: 'won' | 'lost';

  @ApiPropertyOptional({ enum: ['free', 'paid'] })
  @IsOptional()
  @IsIn(['free', 'paid'])
  spin?: 'free' | 'paid';

  @ApiPropertyOptional({ enum: ['toHandOver', 'handedOver'], description: 'Buvette prizes only' })
  @IsOptional()
  @IsIn(['toHandOver', 'handedOver'])
  status?: 'toHandOver' | 'handedOver';

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;
}

export class SpinWheelDto {
  /** The student agreed to pay: required once the free spins are used. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  pay?: boolean;
}
