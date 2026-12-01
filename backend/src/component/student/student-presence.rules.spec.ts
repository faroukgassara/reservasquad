import { describe, expect, it } from '@jest/globals';
import {
  currentStreakRun,
  previousDayKey,
  stampCardPeriodKey,
  stampCardState,
  streakPeriodKey,
  streakTierClaimedInRun,
} from './student-presence.rules';

describe('student presence streak rules', () => {
  it('steps back across month and year boundaries', () => {
    expect(previousDayKey('2026-12-01')).toBe('2026-11-30');
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31');
    expect(previousDayKey('2028-03-01')).toBe('2028-02-29');
  });

  it('counts consecutive days ending today and remembers the first day', () => {
    const run = currentStreakRun(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01'], '2026-12-01');
    expect(run).toEqual({ length: 4, startKey: '2026-11-28' });
  });

  it('keeps a streak alive until the end of the day after the last visit', () => {
    const run = currentStreakRun(['2026-11-29', '2026-11-30'], '2026-12-01');
    expect(run).toEqual({ length: 2, startKey: '2026-11-29' });
  });

  it('ends the streak after a missed day', () => {
    expect(currentStreakRun(['2026-11-28', '2026-11-29'], '2026-12-01')).toEqual({ length: 0, startKey: null });
    expect(currentStreakRun([], '2026-12-01')).toEqual({ length: 0, startKey: null });
  });

  it('only counts the run after a gap', () => {
    const run = currentStreakRun(['2026-11-20', '2026-11-21', '2026-11-30', '2026-12-01'], '2026-12-01');
    expect(run).toEqual({ length: 2, startKey: '2026-11-30' });
  });

  it('keys streak claims to the run, not the day', () => {
    expect(streakPeriodKey({ length: 3, startKey: '2026-11-29' })).toBe('streak:2026-11-29');
    expect(streakPeriodKey({ length: 0, startKey: null })).toBeNull();
  });

  describe('claimed during the current run', () => {
    const run = { length: 12, startKey: '2026-11-20' };

    it('is claimed once per run, so the next day does not re-open it', () => {
      const claims = [{ tierKey: 'streak-3', periodKey: 'streak:2026-11-20' }];
      expect(streakTierClaimedInRun(claims, 'streak-3', run)).toBe(true);
      expect(streakTierClaimedInRun(claims, 'streak-7', run)).toBe(false);
    });

    it('treats old day-keyed claims made during this run as claimed', () => {
      // Claims stored before the fix used the claim day as the period key.
      const claims = [{ tierKey: 'streak-3', periodKey: '2026-12-01' }];
      expect(streakTierClaimedInRun(claims, 'streak-3', run)).toBe(true);
    });

    it('re-opens the reward for a new streak after a break', () => {
      const claims = [
        { tierKey: 'streak-3', periodKey: 'streak:2026-10-01' },
        { tierKey: 'streak-3', periodKey: '2026-10-05' },
      ];
      expect(streakTierClaimedInRun(claims, 'streak-3', run)).toBe(false);
    });

    it('is never claimed when there is no streak', () => {
      const claims = [{ tierKey: 'streak-3', periodKey: '2026-12-01' }];
      expect(streakTierClaimedInRun(claims, 'streak-3', { length: 0, startKey: null })).toBe(false);
    });
  });
});

describe('stamp card that starts over', () => {
  // Card of 10 days: a coffee at 5, a free day at 10.
  const tiers = [
    { key: 'stamp-5', threshold: 5 },
    { key: 'stamp-10', threshold: 10 },
  ];

  it('fills the first card and offers both rewards', () => {
    const state = stampCardState(10, tiers, []);
    expect(state.cardSize).toBe(10);
    expect(state.shownCard).toBe(0);
    expect(state.progressInCard).toBe(10);
    expect(state.tiers.get('stamp-5')?.claimCard).toBe(0);
    expect(state.tiers.get('stamp-10')?.claimCard).toBe(0);
  });

  it('starts a new card once the first one is fully claimed', () => {
    const claims = [
      { tierKey: 'stamp-5', periodKey: stampCardPeriodKey(0) },
      { tierKey: 'stamp-10', periodKey: stampCardPeriodKey(0) },
    ];
    const state = stampCardState(12, tiers, claims);
    expect(state.shownCard).toBe(1);
    expect(state.progressInCard).toBe(2);
    expect(state.tiers.get('stamp-5')?.claimCard).toBeNull();
  });

  it('offers the coffee again on the second card', () => {
    const claims = [
      { tierKey: 'stamp-5', periodKey: 'card:0' },
      { tierKey: 'stamp-10', periodKey: 'card:0' },
    ];
    expect(stampCardState(15, tiers, claims).tiers.get('stamp-5')?.claimCard).toBe(1);
  });

  it('keeps an unclaimed reward from a finished card and shows that card first', () => {
    // Day 13, but the free day of card 1 was never claimed.
    const claims = [{ tierKey: 'stamp-5', periodKey: 'card:0' }];
    const state = stampCardState(13, tiers, claims);
    expect(state.shownCard).toBe(0);
    expect(state.tiers.get('stamp-10')?.claimCard).toBe(0);
    expect(state.tiers.get('stamp-5')?.claimCard).toBeNull();
  });

  it('counts old one-time ("lifetime") claims as the first card', () => {
    const claims = [
      { tierKey: 'stamp-5', periodKey: 'lifetime' },
      { tierKey: 'stamp-10', periodKey: 'lifetime' },
    ];
    const state = stampCardState(12, tiers, claims);
    expect(state.tiers.get('stamp-5')?.claimCard).toBeNull();
    expect(state.shownCard).toBe(1);
  });

  it('shows an empty fresh card right after a fully claimed one', () => {
    const claims = [
      { tierKey: 'stamp-5', periodKey: 'card:0' },
      { tierKey: 'stamp-10', periodKey: 'card:0' },
    ];
    const state = stampCardState(10, tiers, claims);
    expect(state.shownCard).toBe(1);
    expect(state.progressInCard).toBe(0);
  });
});
