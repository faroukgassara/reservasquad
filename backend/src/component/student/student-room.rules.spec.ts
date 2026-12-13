import { describe, expect, it } from '@jest/globals';
import { buildSlots, canStudentCancel, pickSlots } from './student-room.rules';

const at = (iso: string) => new Date(iso);
// Tunis is UTC+1.
const early = at('2026-12-18T05:00:00Z');
const starts = (slots: { startAt: Date }[]) => slots.map((slot) => slot.startAt.toISOString().slice(11, 16));

describe('room slots', () => {
  it('cuts each opening range into hours from its own start', () => {
    const slots = buildSlots('2026-12-18', [{ opens: '08:30', closes: '11:00' }, { opens: '14:00', closes: '16:00' }], [], early);
    expect(starts(slots)).toEqual(['07:30', '08:30', '13:00', '14:00']);
    expect(slots.every((slot) => slot.free)).toBe(true);
  });

  it('keeps hours after midnight on the day they start', () => {
    const slots = buildSlots('2026-12-18', [{ opens: '22:00', closes: '01:00' }], [], early);
    expect(slots.map((slot) => slot.startAt.toISOString())).toEqual([
      '2026-12-18T21:00:00.000Z', '2026-12-18T22:00:00.000Z', '2026-12-18T23:00:00.000Z',
    ]);
  });

  it('treats closing at 00:00 as midnight', () => {
    expect(buildSlots('2026-12-18', [{ opens: '22:00', closes: '00:00' }], [], early)).toHaveLength(2);
  });

  it('leaves out hours that have started', () => {
    const slots = buildSlots('2026-12-18', [{ opens: '08:00', closes: '12:00' }], [], at('2026-12-18T08:00:00Z'));
    expect(starts(slots)).toEqual(['09:00', '10:00']);
  });

  it('marks an hour taken when a booking touches any part of it', () => {
    const busy = [{ startAt: at('2026-12-18T08:30:00Z'), endAt: at('2026-12-18T10:00:00Z') }];
    const slots = buildSlots('2026-12-18', [{ opens: '08:00', closes: '12:00' }], busy, early);
    expect(slots.map((slot) => slot.free)).toEqual([true, false, false, true]);
  });

  it('is empty on a closed day', () => {
    expect(buildSlots('2026-12-18', [], [], early)).toEqual([]);
  });
});

describe('choosing hours', () => {
  const day = buildSlots('2026-12-18', [{ opens: '08:00', closes: '12:00' }, { opens: '14:00', closes: '16:00' }],
    [{ startAt: at('2026-12-18T10:00:00Z'), endAt: at('2026-12-18T11:00:00Z') }], early);

  it('returns the start and end of hours in a row', () => {
    expect(pickSlots(day, at('2026-12-18T07:00:00Z'), 3)).toEqual({ startAt: at('2026-12-18T07:00:00Z'), endAt: at('2026-12-18T10:00:00Z') });
  });

  it.each([
    ['taken', '2026-12-18T09:00:00Z', 2],
    ['not in the day', '2026-12-18T07:30:00Z', 1],
    ['past the end of the day', '2026-12-18T14:00:00Z', 2],
  ])('refuses hours that are %s', (_, start, hours) => {
    expect(pickSlots(day, at(start), hours)).toBeNull();
  });

  it('refuses to jump over the lunch break', () => {
    const open = buildSlots('2026-12-18', [{ opens: '10:00', closes: '12:00' }, { opens: '14:00', closes: '16:00' }], [], early);
    expect(pickSlots(open, at('2026-12-18T10:00:00Z'), 2)).toBeNull();
  });
});

describe('cancelling', () => {
  const startAt = at('2026-12-18T13:00:00Z');
  it('is open until two hours before', () => {
    expect(canStudentCancel(startAt, 0, at('2026-12-18T11:00:00Z'))).toBe(true);
    expect(canStudentCancel(startAt, 0, at('2026-12-18T11:00:01Z'))).toBe(false);
  });
  it('is closed once anything is paid, even a deposit', () => {
    expect(canStudentCancel(startAt, 10, early)).toBe(false);
  });
});
