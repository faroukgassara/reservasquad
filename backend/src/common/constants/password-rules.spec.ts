import { describe, it, expect } from '@jest/globals';
import { validate } from 'class-validator';
import { IsStrongPassword, PASSWORD_MAX_LENGTH } from './password-rules.constant';

class TestDto {
  @IsStrongPassword()
  password!: string;
}

class TestOptionalDto {
  @IsStrongPassword({ optional: true })
  password?: string;
}

describe('password-rules.constant', () => {
  it('exports the length cap', () => {
    expect(PASSWORD_MAX_LENGTH).toBe(120);
  });

  describe('IsStrongPassword decorator', () => {
    it('accepts any non-empty password', async () => {
      const dto = new TestDto();
      dto.password = 'a';
      expect(await validate(dto)).toHaveLength(0);
    });

    it('accepts a password with no uppercase, lowercase mix, or special character', async () => {
      const dto = new TestDto();
      dto.password = 'bibliosquad';
      expect(await validate(dto)).toHaveLength(0);
    });

    it('rejects an empty password', async () => {
      const dto = new TestDto();
      dto.password = '';
      const errors = await validate(dto);
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints?.isNotEmpty).toContain('required');
    });

    it('rejects passwords longer than 120 characters', async () => {
      const dto = new TestDto();
      dto.password = 'a'.repeat(121);
      const errors = await validate(dto);
      expect(errors).toHaveLength(1);
      expect(errors[0].constraints?.maxLength).toContain('cannot exceed 120 characters');
    });

    it('allows undefined when optional: true', async () => {
      const dto = new TestOptionalDto();
      expect(await validate(dto)).toHaveLength(0);
    });
  });
});
