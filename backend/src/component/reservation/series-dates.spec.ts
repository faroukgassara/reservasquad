import { describe, expect, it } from '@jest/globals';
import { tunisDayKey, tunisHour } from '../student/tunis-time';
import { ReservationService } from './reservation.service';

type Expand = (
  startAt: Date,
  endAt: Date,
  frequency: 'WEEKLY' | 'MONTHLY',
  until: Date,
) => { startAt: Date; endAt: Date }[];

const expand = (ReservationService.prototype as unknown as { expandSeriesOccurrences: Expand }).expandSeriesOccurrences;

// 18:00–20:00 in Tunis.
const days = (start: string, frequency: 'WEEKLY' | 'MONTHLY', until: string) =>
  expand(new Date(`${start}T17:00:00.000Z`), new Date(`${start}T19:00:00.000Z`), frequency, new Date(until)).map((o) => {
    expect(tunisHour(o.startAt)).toBe(18);
    expect(o.endAt.getTime() - o.startAt.getTime()).toBe(2 * 3600_000);
    return tunisDayKey(o.startAt);
  });

describe('repeating bookings', () => {
  it('monthly from the 31st stays at the end of each month', () => {
    expect(days('2027-01-31', 'MONTHLY', '2027-05-31')).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });

  it('includes the last day and crosses the year', () => {
    expect(days('2026-11-15', 'MONTHLY', '2027-01-15')).toEqual(['2026-11-15', '2026-12-15', '2027-01-15']);
  });

  it('weekly repeats every seven days', () => {
    expect(days('2026-12-24', 'WEEKLY', '2027-01-07')).toEqual(['2026-12-24', '2026-12-31', '2027-01-07']);
  });
});
