import { IsJWT, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsStudentPassword } from 'src/common/constants/password-rules.constant';

export class ResetPasswordDto {
    @ApiProperty({
        description: 'Password reset JWT token sent by email',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    @IsNotEmpty()
    @IsJWT()
    token: string;

    @ApiProperty({
        description: 'New password chosen by the user',
        example: 'NewSecurePassword123!',
    })
    // Shared by students and staff: any non-empty password passes here, and the service applies
    // the staff rules when the account is not a student's.
    @IsStudentPassword()
    newPassword: string;
}
