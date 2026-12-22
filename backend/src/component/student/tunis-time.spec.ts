import { describe, expect, it } from '@jest/globals';
import { tunisDayKey, tunisMidnight, tunisMonthRange, tunisWeekRange } from './tunis-time';

describe('Tunis calendar boundaries', () => {
  it('starts a Tunis day one hour before UTC midnight', () => {
    expect(tunisMidnight(2026, 11, 1).toISOString()).toBe('2026-11-30T23:00:00.000Z');
  });

  it('counts 00:30 on the 1st (Tunis) in the new month, not the previous one', () => {
    // 00:30 Tunis on 1 Dec = 23:30 UTC on 30 Nov: a UTC month would still say November.
    const justAfterMidnight = new Date('2026-11-30T23:30:00.000Z');
    expect(tunisDayKey(justAfterMidnight)).toBe('2026-12-01');

    const { start, end } = tunisMonthRange(justAfterMidnight);
    expect(start.toISOString()).toBe('2026-11-30T23:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-31T23:00:00.000Z');
    expect(justAfterMidnight >= start && justAfterMidnight < end).toBe(true);
  });

  it('rolls December over into the next year', () => {
    const { end } = tunisMonthRange(new Date('2026-12-15T12:00:00.000Z'));
    expect(end.toISOString()).toBe('2026-12-31T23:00:00.000Z');
    expect(tunisDayKey(end)).toBe('2027-01-01');
  });

  it('keeps 23:30 Tunis on the last day in the old month', () => {
    const lateEvening = new Date('2026-11-30T22:30:00.000Z'); // 23:30 Tunis, 30 Nov
    expect(tunisDayKey(lateEvening)).toBe('2026-11-30');
    expect(tunisMonthRange(lateEvening).start.toISOString()).toBe('2026-10-31T23:00:00.000Z');
  });

  it('runs a week from Monday to Monday', () => {
    const week = { start: new Date('2026-12-20T23:00:00.000Z'), end: new Date('2026-12-27T23:00:00.000Z') };
    expect(tunisWeekRange(new Date('2026-12-22T12:00:00.000Z'))).toEqual(week); // Tuesday
    expect(tunisWeekRange(week.start)).toEqual(week); // Monday 00:00
    expect(tunisWeekRange(new Date('2026-12-27T22:59:59.999Z'))).toEqual(week); // Sunday 23:59
    expect(tunisWeekRange(week.end).start).toEqual(week.end);
  });

  it('keeps one week across the new year', () => {
    const { start, end } = tunisWeekRange(new Date('2027-01-01T12:00:00.000Z'));
    expect([start, end].map((at) => tunisDayKey(at))).toEqual(['2026-12-28', '2027-01-04']);
  });
});
