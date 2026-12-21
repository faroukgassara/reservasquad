import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { EFeedbackCategory, EFeedbackLocation, EFeedbackStatus } from 'src/generated/prisma/client';
import { FEEDBACK_MESSAGE_MAX, FEEDBACK_REPLY_MAX } from 'src/component/feedback/feedback.rules';

export class CreateFeedbackDto {
  @ApiProperty({ enum: EFeedbackCategory })
  @IsEnum(EFeedbackCategory)
  category: EFeedbackCategory;

  @ApiPropertyOptional({ description: 'Required for OTHER', maxLength: FEEDBACK_MESSAGE_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(FEEDBACK_MESSAGE_MAX)
  message?: string;

  @ApiPropertyOptional({ enum: EFeedbackLocation, description: 'Where the problem is' })
  @IsOptional()
  @IsEnum(EFeedbackLocation)
  location?: EFeedbackLocation;

  @ApiPropertyOptional({ description: 'Hide the sender from admins', default: false })
  @IsOptional()
  @IsBoolean()
  /** "Confidential": the sender is kept out of notifications, never hidden from the admin. */
  anonymous?: boolean;
}

export class FetchFeedbacksDto {
  @ApiPropertyOptional({ enum: EFeedbackStatus })
  @IsOptional()
  @IsEnum(EFeedbackStatus)
  status?: EFeedbackStatus;

  @ApiPropertyOptional({ enum: EFeedbackCategory })
  @IsOptional()
  @IsEnum(EFeedbackCategory)
  category?: EFeedbackCategory;
}

export class UpdateFeedbackDto {
  @ApiPropertyOptional({ enum: EFeedbackStatus })
  @IsOptional()
  @IsEnum(EFeedbackStatus)
  status?: EFeedbackStatus;

  @ApiPropertyOptional({ description: 'Reply shown to the student; empty clears it', maxLength: FEEDBACK_REPLY_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(FEEDBACK_REPLY_MAX)
  staffReply?: string;
}
