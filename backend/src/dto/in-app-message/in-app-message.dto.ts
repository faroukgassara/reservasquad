import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { IN_APP_BODY_MAX, IN_APP_TITLE_MAX } from 'src/component/in-app-message/in-app-message.rules';

const WALL_CLOCK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const AUDIENCES = ['ALL', 'SELECTED'] as const;
const TABS = ['LIVE', 'SCHEDULED', 'ENDED'] as const;

export class CreateInAppMessageDto {
  @ApiProperty({ maxLength: IN_APP_TITLE_MAX })
  @IsString()
  @MaxLength(IN_APP_TITLE_MAX + 20) // surrounding spaces are trimmed; the exact limit is checked after
  title: string;

  @ApiProperty({ description: 'HTML content (sanitized on save)' })
  @IsString()
  @MaxLength(IN_APP_BODY_MAX * 2) // before sanitizing; the cleaned body is checked against IN_APP_BODY_MAX
  body: string;

  @ApiProperty({ enum: AUDIENCES })
  @IsIn(AUDIENCES)
  audience: 'ALL' | 'SELECTED';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  clientIds?: string[];

  @ApiPropertyOptional({ description: 'Tunis start (YYYY-MM-DDTHH:mm); omit to publish now' })
  @IsOptional()
  @Matches(WALL_CLOCK)
  startsFor?: string;

  @ApiProperty({ description: 'Tunis end (YYYY-MM-DDTHH:mm)' })
  @Matches(WALL_CLOCK)
  endsFor: string;
}

export class FetchInAppMessagesDto {
  @ApiPropertyOptional({ enum: TABS, default: 'LIVE' })
  @IsOptional()
  @IsIn(TABS)
  tab?: (typeof TABS)[number];
}

export class InAppMessageSearchDto {
  @ApiPropertyOptional({ description: 'Name or phone' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}
