import { applyDecorators } from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Technical cap so a password cannot be an unbounded payload. Not a complexity rule. */
export const PASSWORD_MAX_LENGTH = 120;
export const PASSWORD_MAX_LENGTH_MESSAGE = `Password cannot exceed ${PASSWORD_MAX_LENGTH} characters`;
export const PASSWORD_REQUIRED_MESSAGE = 'Password is required';

export interface IsStrongPasswordOptions {
  optional?: boolean;
}

/**
 * A password only has to be present. No length minimum, and no uppercase, lowercase,
 * or special-character requirements.
 */
export function IsStrongPassword(options?: IsStrongPasswordOptions) {
  const decorators: PropertyDecorator[] = [
    IsString(),
    MaxLength(PASSWORD_MAX_LENGTH, { message: PASSWORD_MAX_LENGTH_MESSAGE }),
  ];

  if (options?.optional) {
    decorators.unshift(IsOptional());
  } else {
    decorators.unshift(IsNotEmpty({ message: PASSWORD_REQUIRED_MESSAGE }));
  }

  return applyDecorators(...decorators);
}

/** Same rule as {@link IsStrongPassword}: not empty, nothing else. */
export function IsStudentPassword() {
  return IsStrongPassword();
}
