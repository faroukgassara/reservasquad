import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export const STUDENT_SORTS = [
  'createdAt',
  'firstName',
  'status',
  'points',
  'monthlyPoints',
  'totalSpent',
  'monthlySpent',
  'visits',
] as const;

export class ListStudentSpaceDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  perPage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @ApiPropertyOptional({ enum: STUDENT_SORTS })
  @IsOptional()
  @IsIn(STUDENT_SORTS)
  sortBy?: (typeof STUDENT_SORTS)[number];

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export class SetStudentStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })
  @IsIn(['ACTIVE', 'INACTIVE'])
  status: 'ACTIVE' | 'INACTIVE';
}

export class SetStudentPointsDto {
  @ApiProperty({ description: 'New points balance (0 or more)' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000)
  balance: number;

  @ApiProperty({ description: 'Why the balance is changing' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  note: string;
}
