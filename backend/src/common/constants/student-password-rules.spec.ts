import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterStudentDto } from 'src/dto/login/registerStudent.dto';
import { SetProfessorPasswordDto } from 'src/dto/professor/setProfessorPassword.dto';
import { isStrongPassword } from './password-rules.constant';

const registerErrors = async (password: string) => {
  const dto = plainToInstance(RegisterStudentDto, {
    firstName: 'Ahlem',
    lastName: 'Lahyeni',
    email: 'ahlem@example.tn',
    phone: '20123456',
    password,
  });
  return (await validate(dto)).filter((error) => error.property === 'password');
};

describe('student password rules', () => {
  it('accepts any non-empty password for students', async () => {
    expect(await registerErrors('a')).toHaveLength(0);
    expect(await registerErrors('1234')).toHaveLength(0);
    expect(await registerErrors('simple')).toHaveLength(0);
  });

  it('refuses an empty password', async () => {
    expect(await registerErrors('')).not.toHaveLength(0);
  });

  it('keeps the strong rules for staff passwords', async () => {
    const weak = plainToInstance(SetProfessorPasswordDto, { newPassword: 'simple' });
    expect((await validate(weak)).length).toBeGreaterThan(0);
    const strong = plainToInstance(SetProfessorPasswordDto, { newPassword: 'Strong1!' });
    expect(await validate(strong)).toHaveLength(0);
    expect(isStrongPassword('simple')).toBe(false);
    expect(isStrongPassword('Strong1!')).toBe(true);
  });
});
