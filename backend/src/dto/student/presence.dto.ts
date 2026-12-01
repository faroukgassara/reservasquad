import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class PresenceRewardTierDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  key: string;

  @ApiProperty({ example: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  threshold: number;

  @ApiProperty({ enum: ['pass', 'buvette'] })
  @IsIn(['pass', 'buvette'])
  rewardKind: 'pass' | 'buvette';

  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiProperty({ example: 'Café offert' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label: string;
}

export class UpdatePresenceRewardSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ type: [PresenceRewardTierDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PresenceRewardTierDto)
  stampTiers: PresenceRewardTierDto[];

  @ApiProperty({ type: [PresenceRewardTierDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PresenceRewardTierDto)
  monthlyTiers: PresenceRewardTierDto[];

  @ApiProperty({ type: [PresenceRewardTierDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PresenceRewardTierDto)
  streakTiers: PresenceRewardTierDto[];
}

export class ClaimPresenceRewardDto {
  @ApiProperty({ enum: ['STAMP', 'MONTHLY', 'STREAK'] })
  @IsIn(['STAMP', 'MONTHLY', 'STREAK'])
  track: 'STAMP' | 'MONTHLY' | 'STREAK';

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  tierKey: string;
}
