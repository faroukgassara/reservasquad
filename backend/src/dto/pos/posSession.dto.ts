import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class FetchPosSessionsDto {
  @ApiPropertyOptional({ example: '2026-10-01T00:00:00.000Z', description: 'Opened at or after' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-01T00:00:00.000Z', description: 'Exclusive upper bound' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export class OpenPosSessionDto {
  @ApiPropertyOptional({ example: 199.1, description: 'Only used when the settings allow the cashier to override the amount' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  openingCash?: number;
}

export class UpdatePosSettingsDto {
  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  defaultOpeningCash: number;

  @ApiProperty({ default: false, description: 'Let the cashier change the amount when opening a session' })
  @Type(() => Boolean)
  @IsBoolean()
  allowCashierOverride: boolean;

  @ApiProperty({ default: false, description: 'Synchronize POS session revenue with daily income on close' })
  @Type(() => Boolean)
  @IsBoolean()
  syncDailyIncome: boolean;
}

export class ClosePosSessionDto {
  @ApiProperty({ example: 100, description: 'Cash counted and left in the drawer' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  countedFloat: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}