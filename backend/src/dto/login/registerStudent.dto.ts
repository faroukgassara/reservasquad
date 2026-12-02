import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Length, Matches } from 'class-validator';
import { EmailTransform } from 'src/common/decorator/email-transform.decorator';
import { IsStudentPassword } from 'src/common/constants/password-rules.constant';

export class RegisterStudentDto {
  @ApiProperty({ example: 'Jane' })
  @IsString()
  @IsNotEmpty()
  @Length(1, 255)
  firstName: string;

  @ApiProperty({ example: 'Doe' })
  @IsString()
  @IsNotEmpty()
  @Length(1, 255)
  lastName: string;

  @ApiProperty({ example: 'jane.doe@example.com' })
  @EmailTransform()
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: '+21612345678' })
  @IsString()
  @IsNotEmpty()
  @Length(6, 40)
  phone: string;

  @ApiPropertyOptional({ example: '01234567', description: 'Tunisian national ID (8 digits), optional' })
  @IsOptional()
  @IsString()
  @Matches(/^(\d{8})?$/, { message: 'CIN must contain exactly 8 digits' })
  cin?: string;

  @ApiProperty({ example: 'StrongPass1!' })
  @IsStudentPassword()
  password: string;

  @ApiPropertyOptional({ example: 'K7M2QXPA', description: 'Referral code from a share link; ignored when unknown' })
  @IsOptional()
  @IsString()
  @Length(0, 32)
  referralCode?: string;
}
