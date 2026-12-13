import { describe, expect, it } from '@jest/globals';
import { currentPass, fitsBefore, nextPass, renewalStart } from './student-pass-today';

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const pass = (id: string, start: string, end: string, duration = 30, unit = 'DAY') => ({
  id,
  startDate: day(start),
  endDate: day(end),
  duration,
  unit,
});
const today = day('2026-12-13');

describe('the pass valid today', () => {
  it('is the running one, not a paid renewal that ends later', () => {
    const running = pass('running', '2026-11-18', '2026-12-17');
    const renewal = pass('renewal', '2026-12-18', '2027-01-16');
    expect(currentPass([renewal, running], today)?.id).toBe('running');
    expect(nextPass([renewal, running], today)?.id).toBe('renewal');
  });

  it('covers its first and last day', () => {
    expect(currentPass([pass('a', '2026-12-13', '2026-12-19', 7)], today)?.id).toBe('a');
    expect(currentPass([pass('a', '2026-12-07', '2026-12-13', 7)], today)?.id).toBe('a');
    expect(currentPass([pass('a', '2026-12-06', '2026-12-12', 7)], today)).toBeNull();
  });

  it('is the one ending last when two run at once', () => {
    const passes = [pass('day', '2026-12-13', '2026-12-13', 1), pass('month', '2026-12-01', '2026-12-30')];
    expect(currentPass(passes, today)?.id).toBe('month');
  });

  it('takes the earliest of several passes to come', () => {
    const passes = [pass('late', '2027-02-01', '2027-03-02'), pass('soon', '2026-12-20', '2027-01-18')];
    expect(nextPass(passes, today)?.id).toBe('soon');
  });
});

describe('renewalStart', () => {
  it('starts the day after the current pass ends', () => {
    expect(renewalStart(pass('a', '2026-11-18', '2026-12-17'), null, today)).toEqual(day('2026-12-18'));
  });

  it('opens for the last 7 days only', () => {
    expect(renewalStart(pass('a', '2026-11-20', '2026-12-19'), null, today)).toEqual(day('2026-12-20'));
    expect(renewalStart(pass('a', '2026-11-21', '2026-12-20'), null, today)).toBeNull();
  });

  it('is possible on the last day', () => {
    expect(renewalStart(pass('a', '2026-11-14', '2026-12-13'), null, today)).toEqual(day('2026-12-14'));
  });

  it('is refused for a day pass and when a next pass is already paid', () => {
    expect(renewalStart(pass('a', '2026-12-13', '2026-12-13', 1), null, today)).toBeNull();
    const next = pass('b', '2026-12-18', '2027-01-16');
    expect(renewalStart(pass('a', '2026-11-18', '2026-12-17'), next, today)).toBeNull();
  });
});

describe('fitsBefore', () => {
  it('refuses a pass that would run into the next one', () => {
    const next = pass('b', '2026-12-20', '2027-01-18');
    expect(fitsBefore(next, today, 7, 'DAY')).toBe(true);
    expect(fitsBefore(next, today, 14, 'DAY')).toBe(false);
    expect(fitsBefore(null, today, 14, 'DAY')).toBe(true);
  });
});
