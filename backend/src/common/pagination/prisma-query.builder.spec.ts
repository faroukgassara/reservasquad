import { describe, expect, it } from '@jest/globals';
import { buildSearchWhere } from './prisma-query.builder';

const has = (value: string) => ({ contains: value, mode: 'insensitive' });

describe('buildSearchWhere', () => {
  it('matches the whole text on each field by default', () => {
    expect(buildSearchWhere(' Ben Haj ', ['lastName', 'user.email'])).toEqual({
      OR: [{ lastName: has('Ben Haj') }, { user: { email: has('Ben Haj') } }],
    });
  });

  it('by words: every word must match, each on any field, so a full name is found', () => {
    expect(buildSearchWhere('Adam  Ben', ['firstName', 'lastName'], { byWords: true })).toEqual({
      AND: [
        { OR: [{ firstName: has('Adam') }, { lastName: has('Adam') }] },
        { OR: [{ firstName: has('Ben') }, { lastName: has('Ben') }] },
      ],
    });
  });

  it('ignores an empty search', () => {
    expect(buildSearchWhere('   ', ['firstName'], { byWords: true })).toBeUndefined();
  });
});
