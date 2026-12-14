import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { MESSAGE_MAX } from 'src/component/message/message.rules';
import type { EStoryReportReason } from 'src/generated/prisma/client';

const REASONS = ['RUDE', 'OTHER'] as const satisfies readonly EStoryReportReason[];

export class SendMessageDto {
  @ApiProperty({ maxLength: MESSAGE_MAX })
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_MAX)
  text: string;
}

export class ReadMessagesDto {
  @ApiProperty({ description: 'The last message on screen' })
  @IsUUID()
  messageId: string;
}

export class ReportMessageDto extends ReadMessagesDto {
  @ApiProperty({ enum: REASONS })
  @IsIn(REASONS)
  reason: EStoryReportReason;
}

export class AcceptMessagesDto {
  @ApiProperty({ description: 'False: nobody can write to me' })
  @IsBoolean()
  accepts: boolean;
}

export class MessageSettingsDto {
  @ApiProperty()
  @IsBoolean()
  open: boolean;
}
