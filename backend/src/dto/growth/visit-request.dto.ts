import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { VISIT_MOMENTS, VISIT_PROFILES } from 'src/component/growth/visit-request.rules';
import { EVisitRequestKind, EVisitRequestStatus } from 'src/generated/prisma/client';

const trimmed = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** What a visitor sends from the public page. */
export class CreateVisitRequestDto {
  @ApiProperty({ enum: EVisitRequestKind })
  @IsIn(Object.values(EVisitRequestKind))
  kind: EVisitRequestKind;

  @ApiProperty()
  @trimmed()
  @IsString()
  @Length(2, 80)
  name: string;

  @ApiProperty({ example: '20 123 456' })
  @IsString()
  @MaxLength(40)
  phone: string;

  @ApiPropertyOptional({ enum: VISIT_PROFILES })
  @IsOptional()
  @IsIn(VISIT_PROFILES)
  profile?: string;

  @ApiPropertyOptional({ example: '2027-01-04' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  wantedOn?: string;

  @ApiPropertyOptional({ enum: VISIT_MOMENTS })
  @IsOptional()
  @IsIn(VISIT_MOMENTS)
  moment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  people?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @trimmed()
  @IsString()
  @MaxLength(500)
  message?: string;

  @ApiPropertyOptional({ description: 'The channel named in the link (?src=)' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  source?: string;

  @ApiProperty({ enum: ['fr', 'en', 'ar'] })
  @IsIn(['fr', 'en', 'ar'])
  locale: string;

  /** A field people never see. Only robots fill it. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

export class VisitRequestStatusDto {
  @ApiProperty({ enum: EVisitRequestStatus })
  @IsIn(Object.values(EVisitRequestStatus))
  status: EVisitRequestStatus;
}
