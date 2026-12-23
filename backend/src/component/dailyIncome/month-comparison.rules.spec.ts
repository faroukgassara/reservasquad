import { describe, expect, it } from '@jest/globals';
import { periodBefore } from './month-comparison.rules';

const day = (key: string) => new Date(`${key}T00:00:00Z`);
const keys = ({ from, until }: { from: Date; until: Date }) => [from, until].map((date) => date.toISOString().slice(0, 10));

describe('the same days of an earlier month', () => {
  it('goes back a year or a month', () => {
    expect(keys(periodBefore(day('2026-12-23'), 12))).toEqual(['2025-12-01', '2025-12-23']);
    expect(keys(periodBefore(day('2026-12-23'), 1))).toEqual(['2026-11-01', '2026-11-23']);
    expect(keys(periodBefore(day('2027-01-05'), 1))).toEqual(['2026-12-01', '2026-12-05']);
  });

  it('stops at the end of a shorter month', () => {
    expect(keys(periodBefore(day('2027-03-31'), 1))).toEqual(['2027-02-01', '2027-02-28']);
    expect(keys(periodBefore(day('2028-02-29'), 12))).toEqual(['2027-02-01', '2027-02-28']);
  });
});
