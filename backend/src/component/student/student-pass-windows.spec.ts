import { describe, expect, it } from '@jest/globals';
import {
  classifyTimedDayPass,
  hoursLabelForWindow,
  isHalfDayPass,
  isMorningHalfDayPass,
  isTimedDayPassAvailableNow,
} from './student-pass-windows';

describe('timed day-pass windows', () => {
  it('classifies the three reception day passes (with or without duration fields)', () => {
    expect(classifyTimedDayPass('Abonnement Demi-Journée (JOUR)', 1, 'DAY')).toBe('jour');
    expect(classifyTimedDayPass('Abonnement Demi-Journée (Nuit)', 1, 'DAY')).toBe('nuit');
    expect(classifyTimedDayPass('Abonnement Journée Complet', 1, 'DAY')).toBe('complet');
    expect(classifyTimedDayPass('Abonnement Journée Complet été', 1, 'DAY')).toBe('complet');

    // Till products often lack subscriptionDuration / unit.
    expect(classifyTimedDayPass('Abonnement Demi-Journée (JOUR)', null, null)).toBe('jour');
    expect(classifyTimedDayPass('Abonnement Demi-Journée (Nuit)', null, null)).toBe('nuit');
    expect(classifyTimedDayPass('Abonnement Journée Complet', null, null)).toBe('complet');
  });

  it('treats morning demi-journée as a half day, including multi-day morning memberships', () => {
    expect(isMorningHalfDayPass('Abonnement Demi-Journée (JOUR)', 1, 'DAY')).toBe(true);
    expect(isMorningHalfDayPass('Abonnement 7 J Demi-journée', 7, 'DAY')).toBe(true);
    expect(isMorningHalfDayPass('Abonnement Demi-Journée (Nuit)', 1, 'DAY')).toBe(false);
    expect(isMorningHalfDayPass('Abonnement Journée Complet', 1, 'DAY')).toBe(false);
    expect(isMorningHalfDayPass('Abonnement 7 J journée complet', 7, 'DAY')).toBe(false);
  });

  it('counts both demi-journées, morning and night, as a half day', () => {
    expect(isHalfDayPass('Abonnement Demi-Journée (JOUR)')).toBe(true);
    expect(isHalfDayPass('Abonnement Demi-Journée (Nuit)')).toBe(true);
    expect(isHalfDayPass('Abonnement 7 J Demi-journée')).toBe(true);
    expect(isHalfDayPass('Abonnement Journée Complet')).toBe(false);
    expect(isHalfDayPass('Supplément nuit')).toBe(false);
  });

  it('ignores multi-day abonnements', () => {
    expect(classifyTimedDayPass('Abonnement 7 J Demi-journée', 7, 'DAY')).toBeNull();
    expect(classifyTimedDayPass('Abonnement 7 J journée complet', 7, 'DAY')).toBeNull();
    expect(classifyTimedDayPass('Abonnement 30 J journée complet', 30, 'DAY')).toBeNull();
    expect(classifyTimedDayPass('Abonnement 7 J Demi-journée', null, null)).toBeNull();
    expect(classifyTimedDayPass('Abonnement 7 J journée complet', null, null)).toBeNull();
    expect(classifyTimedDayPass('Abonnement 2 Mois Journée Complet', null, null)).toBeNull();
  });

  it('opens jour + complet in the morning, nuit + complet after 15:00', () => {
    // 10:00 Tunis = 09:00 UTC (no DST in Tunisia)
    const morning = new Date('2026-12-03T09:00:00.000Z');
    expect(isTimedDayPassAvailableNow('jour', morning)).toBe(true);
    expect(isTimedDayPassAvailableNow('nuit', morning)).toBe(false);
    expect(isTimedDayPassAvailableNow('complet', morning)).toBe(true);

    // 16:00 Tunis = 15:00 UTC
    const afternoon = new Date('2026-12-03T15:00:00.000Z');
    expect(isTimedDayPassAvailableNow('jour', afternoon)).toBe(false);
    expect(isTimedDayPassAvailableNow('nuit', afternoon)).toBe(true);
    expect(isTimedDayPassAvailableNow('complet', afternoon)).toBe(true);

    // 07:30 Tunis = 06:30 UTC — before opening
    const early = new Date('2026-12-03T06:30:00.000Z');
    expect(isTimedDayPassAvailableNow('jour', early)).toBe(false);
    expect(isTimedDayPassAvailableNow('nuit', early)).toBe(false);
    expect(isTimedDayPassAvailableNow('complet', early)).toBe(false);
  });

  it('exposes stable hours labels', () => {
    expect(hoursLabelForWindow('jour')).toBe('08:00–15:00');
    expect(hoursLabelForWindow('nuit')).toBe('15:00–00:00');
    expect(hoursLabelForWindow('complet')).toBe('08:00–00:00');
  });
});
