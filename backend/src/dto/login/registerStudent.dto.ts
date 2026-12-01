import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Length, Matches } from 'class-validator';
import { EmailTransform } from 'src/common/decorator/email-transform.decorator';
import { IsStrongPassword } from 'src/common/constants/password-rules.constant';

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

  @ApiPropertyOptional({ example: '+21612345678' })
  @IsOptional()
  @IsString()
  @Length(6, 40)
  phone?: string;

  @ApiPropertyOptional({ example: '01234567', description: 'Tunisian national ID (8 digits), optional' })
  @IsOptional()
  @IsString()
  @Matches(/^(\d{8})?$/, { message: 'CIN must contain exactly 8 digits' })
  cin?: string;

  @ApiProperty({ example: 'StrongPass1!' })
  @IsStrongPassword()
  password: string;
}
