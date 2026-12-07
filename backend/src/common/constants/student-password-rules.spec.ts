import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterStudentDto } from 'src/dto/login/registerStudent.dto';
import { SetProfessorPasswordDto } from 'src/dto/professor/setProfessorPassword.dto';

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

  it('accepts any non-empty professor portal password', async () => {
    const simple = plainToInstance(SetProfessorPasswordDto, { newPassword: 'simple' });
    expect(await validate(simple)).toHaveLength(0);
    const empty = plainToInstance(SetProfessorPasswordDto, { newPassword: '' });
    expect((await validate(empty)).length).toBeGreaterThan(0);
  });
});
