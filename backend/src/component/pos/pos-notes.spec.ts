import { describe, expect, it } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { isPointsSettledDocument, isReservedNote, staffNote } from './pos.utils';

describe('student-space note markers', () => {
  it('recognises the markers, with or without a suffix', () => {
    expect(isReservedNote('ESPACE_REWARD')).toBe(true);
    expect(isReservedNote('ESPACE_PRESENCE_REWARD')).toBe(true);
    expect(isReservedNote('ESPACE_ENTER|MOCK_ESPACE_SEED|today')).toBe(true);
    expect(isReservedNote('ESPACE_BUVETTE')).toBe(true);
    expect(isReservedNote('Client paid half, rest next week')).toBe(false);
    expect(isReservedNote('ESPACE_REWARDS are great')).toBe(false);
    expect(isReservedNote(null)).toBe(false);
  });

  it('keeps ordinary staff notes, trimmed', () => {
    expect(staffNote('  Paid by cheque  ')).toBe('Paid by cheque');
    expect(staffNote('   ')).toBeNull();
    expect(staffNote(undefined)).toBeNull();
  });

  it('refuses a staff note that would make a cash sale count as paid with points', () => {
    expect(() => staffNote('ESPACE_REWARD')).toThrow(BadRequestException);
    expect(() => staffNote(' ESPACE_PRESENCE_REWARD ')).toThrow(BadRequestException);
    // That is exactly what the revenue exclusion keys on.
    expect(isPointsSettledDocument('ESPACE_REWARD')).toBe(true);
  });
});
