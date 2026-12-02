import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_TITLE_MAX,
  type AnnouncementAudience,
  type AnnouncementPage,
} from 'src/component/announcement/announcement.rules';

const PAGES = Object.keys(ANNOUNCEMENT_PAGES);
const AUDIENCES: AnnouncementAudience[] = ['ALL', 'SELECTED'];
/** Generous cap on one hand-picked list; "all clients" doesn't send ids. */
const SELECTED_MAX = 1000;

export class TestAnnouncementDto {
  @ApiProperty({ maxLength: ANNOUNCEMENT_TITLE_MAX })
  @IsString()
  @MaxLength(ANNOUNCEMENT_TITLE_MAX + 20) // extra spaces are trimmed; the exact limit is checked after
  title: string;

  @ApiProperty({ maxLength: ANNOUNCEMENT_BODY_MAX })
  @IsString()
  @MaxLength(ANNOUNCEMENT_BODY_MAX + 20)
  body: string;

  @ApiProperty({ enum: PAGES })
  @IsIn(PAGES)
  page: AnnouncementPage;
}

export class AnnouncementAudienceDto {
  @ApiProperty({ enum: AUDIENCES })
  @IsIn(AUDIENCES)
  audience: AnnouncementAudience;

  @ApiPropertyOptional({ type: [String], description: 'Client ids, for SELECTED' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SELECTED_MAX)
  @IsUUID('all', { each: true })
  clientIds?: string[];
}

export class SendAnnouncementDto extends TestAnnouncementDto {
  @ApiPropertyOptional({ description: 'Tunis date and time to send it at (YYYY-MM-DDTHH:mm); omit to send now' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  scheduledFor?: string;

  @ApiProperty({ enum: AUDIENCES })
  @IsIn(AUDIENCES)
  audience: AnnouncementAudience;

  @ApiPropertyOptional({ type: [String], description: 'Client ids, for SELECTED' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SELECTED_MAX)
  @IsUUID('all', { each: true })
  clientIds?: string[];
}

export class AnnouncementSearchDto {
  @ApiPropertyOptional({ description: 'Name or phone' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}
