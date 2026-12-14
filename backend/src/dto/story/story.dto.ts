import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { CAPTION_MAX } from 'src/component/story/story.rules';
import type { EStoryAction, EStoryReaction, EStoryReportReason } from 'src/generated/prisma/client';

const REACTIONS = ['HEART', 'FIRE', 'LAUGH', 'CLAP'] as const satisfies readonly EStoryReaction[];
const REASONS = ['SHOWS_ME', 'RUDE', 'OTHER'] as const satisfies readonly EStoryReportReason[];
const ACTIONS = ['ROOMS', 'BUVETTE', 'WHEEL', 'PASSES'] as const satisfies readonly EStoryAction[];

/** Sent beside a photo, so "true" arrives as text (and any other text must not count as yes). */
const FormBoolean = () => Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true');

export class PostStoryDto {
  @ApiPropertyOptional({ maxLength: CAPTION_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(CAPTION_MAX)
  caption?: string;
}

export class PostCentreStoryDto {
  @ApiPropertyOptional({ maxLength: CAPTION_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(CAPTION_MAX)
  caption?: string;

  @ApiPropertyOptional({ enum: ACTIONS })
  @IsOptional()
  @IsIn(ACTIONS)
  action?: EStoryAction;

  @ApiPropertyOptional({ description: 'Tell every student' })
  @IsOptional()
  @FormBoolean()
  @IsBoolean()
  notify?: boolean;
}

export class ReactStoryDto {
  @ApiProperty({ enum: REACTIONS, nullable: true })
  @ValidateIf((dto: ReactStoryDto) => dto.reaction !== null)
  @IsIn(REACTIONS)
  reaction: EStoryReaction | null;
}

export class ReportStoryDto {
  @ApiProperty({ enum: REASONS })
  @IsIn(REASONS)
  reason: EStoryReportReason;
}

export class ListStoriesDto {
  @ApiPropertyOptional({ enum: ['live', 'reported', 'ended'] })
  @IsOptional()
  @IsIn(['live', 'reported', 'ended'])
  show?: 'live' | 'reported' | 'ended';

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  perPage?: number;
}

export class StorySettingsDto {
  @ApiProperty()
  @IsBoolean()
  studentsCanPost: boolean;
}

export class BlockStoryAuthorDto {
  @ApiProperty()
  @IsBoolean()
  blocked: boolean;
}
