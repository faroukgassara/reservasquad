import { describe, expect, it } from '@jest/globals';
import {
  isConfigured,
  nextChange,
  periodAround,
  resolveDate,
  validateWeek,
  type DayRow,
  type ScheduleDef,
  type TimeRange,
  type WeekHours,
} from './opening-calendar.rules';

const r = (opens: string, closes: string): TimeRange => ({ opens, closes });
const every = (ranges: TimeRange[]): WeekHours => Array.from({ length: 7 }, () => ranges.map((x) => ({ ...x })));

const NORMAL: ScheduleDef = { id: 'normal', name: 'Normal', color: 'slate', week: every([r('08:00', '00:00')]), isDefault: true };
const FERME: ScheduleDef = { id: 'ferme', name: 'Fermé', color: 'red', week: every([]), isDefault: false };
const RAMADAN: ScheduleDef = {
  id: 'ramadan',
  name: 'Ramadan',
  color: 'sky',
  week: every([r('10:00', '17:00'), r('21:00', '01:00')]),
  isDefault: false,
};
const SUNDAY_OFF: ScheduleDef = {
  ...NORMAL,
  week: [...every([r('08:00', '20:00')]).slice(0, 6), []],
};

const rows = (...list: DayRow[]) => new Map(list.map((row) => [row.date, row]));
/** Ramadan from Dec 7 to Dec 21, with Aïd (closed) on Dec 11. */
const RAMADAN_ROWS = rows(
  ...['07', '08', '09', '10', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21'].map((d) => ({
    date: `2026-12-${d}`,
    scheduleId: RAMADAN.id,
    note: null,
  })),
  { date: '2026-12-11', scheduleId: FERME.id, note: 'Aïd' },
);
const ALL = [NORMAL, FERME, RAMADAN];

describe('validateWeek', () => {
  it('accepts 08:00–00:00 and 21:00–01:00', () => {
    expect(validateWeek(every([r('08:00', '00:00')]))).toBeNull();
    expect(validateWeek(every([r('10:00', '17:00'), r('21:00', '01:00')]))).toBeNull();
  });

  it('rejects bad shapes', () => {
    expect(validateWeek(every([r('08:00', '10:00')]).slice(0, 6))).not.toBeNull();
    expect(validateWeek(every([r('8:00', '10:00')]))).not.toBeNull();
    expect(
      validateWeek(every([r('01:00', '02:00'), r('03:00', '04:00'), r('05:00', '06:00'), r('07:00', '08:00'), r('09:00', '10:00')])),
    ).not.toBeNull();
    expect(validateWeek(every([r('08:00', '12:00'), r('11:00', '13:00')]))).not.toBeNull();
    expect(validateWeek(every([{ opens: '08:00' } as TimeRange]))).not.toBeNull();
  });
});

describe('resolveDate', () => {
  it('falls back to the default', () => {
    const day = resolveDate('2026-12-09', [NORMAL, RAMADAN], new Map());
    expect(day).toMatchObject({ date: '2026-12-09', scheduleId: NORMAL.id, weekday: 2, closed: false, note: null });
  });

  it('uses the colored row and its note', () => {
    const day = resolveDate('2026-12-11', ALL, RAMADAN_ROWS);
    expect(day).toMatchObject({ scheduleId: FERME.id, closed: true, note: 'Aïd', ranges: [] });
  });

  it('closes a weekday the schedule marks closed', () => {
    expect(resolveDate('2026-12-13', [SUNDAY_OFF], new Map()).closed).toBe(true);
  });
});

describe('isConfigured', () => {
  it('needs a default with at least one open day', () => {
    expect(isConfigured([])).toBe(false);
    expect(isConfigured([{ ...NORMAL, week: every([]) }])).toBe(false);
    expect(isConfigured([NORMAL])).toBe(true);
  });
});

describe('periodAround', () => {
  it('finds the colored stretch', () => {
    expect(periodAround('2026-12-09', ALL, RAMADAN_ROWS)).toEqual({
      scheduleId: RAMADAN.id,
      note: null,
      startDate: '2026-12-07',
      endDate: '2026-12-10',
    });
  });
});

describe('nextChange', () => {
  it('finds a change within 3 days', () => {
    expect(nextChange('2026-12-09', ALL, RAMADAN_ROWS)).toMatchObject({ date: '2026-12-11', closed: true, note: 'Aïd' });
    expect(nextChange('2026-12-05', ALL, RAMADAN_ROWS)).toMatchObject({ date: '2026-12-07', scheduleName: 'Ramadan' });
    expect(nextChange('2026-12-01', ALL, RAMADAN_ROWS)).toBeNull();
  });
});
