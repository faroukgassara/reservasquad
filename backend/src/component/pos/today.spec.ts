import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { tunisDayRange } from '../student/tunis-time';
import { todayDateOnly } from './pos.utils';

describe('"today" is the Tunisian day, even on a UTC server', () => {
  afterEach(() => jest.useRealTimers());

  it('is already the next day at 00:30 in Tunis', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-07T23:30:00.000Z'));
    expect(todayDateOnly().toISOString()).toBe('2026-12-08T00:00:00.000Z');
    expect(tunisDayRange().start.toISOString()).toBe('2026-12-07T23:00:00.000Z');
    expect(tunisDayRange().end.toISOString()).toBe('2026-12-08T23:00:00.000Z');
  });
});
