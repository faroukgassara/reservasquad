import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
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
  ValidateNested,
} from 'class-validator';
import { EmailTransform } from 'src/common/decorator/email-transform.decorator';
import { IsStudentPassword } from 'src/common/constants/password-rules.constant';
import {
  STUDENT_MAX_LINES_PER_ORDER,
  STUDENT_MAX_QTY_PER_LINE,
  STUDENT_MAX_REDEEM_QTY,
} from 'src/component/student/student-stock';

export class ApplyStudentPassDto {
  @ApiProperty({ description: 'PosProduct id of the pass / membership' })
  @IsUUID()
  productId: string;
}

export class StudentBuvetteOrderLineDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  // Whole items only, and a sane ceiling: these orders reserve stock before anyone has paid.
  @ApiProperty({ example: 1, minimum: 1, maximum: STUDENT_MAX_QTY_PER_LINE })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(STUDENT_MAX_QTY_PER_LINE)
  quantity: number;
}

export class CreateStudentBuvetteOrderDto {
  @ApiProperty({ type: [StudentBuvetteOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STUDENT_MAX_LINES_PER_ORDER)
  @ValidateNested({ each: true })
  @Type(() => StudentBuvetteOrderLineDto)
  lines: StudentBuvetteOrderLineDto[];
}

export class RedeemStudentRewardDto {
  @ApiProperty({ enum: ['pass', 'buvette'] })
  @IsIn(['pass', 'buvette'])
  kind: 'pass' | 'buvette';

  @ApiProperty()
  @IsUUID()
  productId: string;

  // Whole items only: a fractional quantity ("0.01 coffee") would cost a fraction of a point.
  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: STUDENT_MAX_REDEEM_QTY, description: 'Quantity for buvette items (default 1)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(STUDENT_MAX_REDEEM_QTY)
  quantity?: number;
}

export class StudentLeaderboardQueryDto {
  // Attendance first: the board should reward coming to study, not spending.
  @ApiPropertyOptional({ enum: ['purchases', 'hours'], default: 'hours' })
  @IsOptional()
  @IsIn(['purchases', 'hours'])
  type?: 'purchases' | 'hours' = 'hours';

  @ApiPropertyOptional({ enum: ['month'], default: 'month' })
  @IsOptional()
  @IsIn(['month'])
  period?: 'month' = 'month';

  @ApiPropertyOptional({ enum: ['me'], description: 'Only the student and their nearest rival' })
  @IsOptional()
  @IsIn(['me'])
  around?: 'me';
}

export class StudentPointsHistoryQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  perPage?: number = 20;
}

export class CompleteEspaceJoinDto {
  @ApiProperty({ example: 'StrongPass1!' })
  @IsStudentPassword()
  password: string;

  @ApiPropertyOptional({
    description: 'Required when the caisse client has no email yet',
    example: 'jane.doe@example.com',
  })
  @IsOptional()
  @EmailTransform()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+21612345678' })
  @IsOptional()
  @IsString()
  phone?: string;
}

export class UpdateStudentProfileDto {
  @ApiProperty({ example: 'Jane' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName: string;

  @ApiProperty({ example: 'Doe' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ example: 'jane.doe@example.com' })
  @EmailTransform()
  @IsEmail()
  email: string;

  @ApiPropertyOptional({ example: '+21612345678' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ example: '12345678' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cin?: string;

}

export class ChangeStudentPasswordDto {
  @ApiProperty({ example: 'OldPass1!' })
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @ApiProperty({ example: 'NewPass1!' })
  @IsStudentPassword()
  newPassword: string;
}
