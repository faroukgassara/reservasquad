import { describe, expect, it } from '@jest/globals';
import { isReviewAskOpen, ReviewAskState, shouldAskForReview } from './review.rules';

const NOW = new Date('2026-12-16T19:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
const state = (over: Partial<ReviewAskState> = {}): ReviewAskState => ({
  askCount: 1,
  lastAskedAt: daysAgo(0),
  dismissedAt: null,
  openedAt: null,
  ...over,
});

describe('when to ask for a Google review', () => {
  it('waits for the third visit', () => {
    expect([1, 2, 3, 40].map((visits) => shouldAskForReview(visits, null, NOW))).toEqual([false, false, true, true]);
  });

  it('reminds once, a week later at the earliest', () => {
    expect(shouldAskForReview(5, state({ lastAskedAt: daysAgo(6.9) }), NOW)).toBe(false);
    expect(shouldAskForReview(5, state({ lastAskedAt: daysAgo(7) }), NOW)).toBe(true);
  });

  it('then leaves them alone for six months', () => {
    expect(shouldAskForReview(60, state({ askCount: 2, lastAskedAt: daysAgo(182) }), NOW)).toBe(false);
    expect(shouldAskForReview(60, state({ askCount: 2, lastAskedAt: daysAgo(183) }), NOW)).toBe(true);
  });

  it('never asks again someone who opened Google, even by themselves', () => {
    expect(shouldAskForReview(60, state({ openedAt: daysAgo(400), lastAskedAt: daysAgo(400) }), NOW)).toBe(false);
    expect(shouldAskForReview(3, state({ askCount: 0, lastAskedAt: null, openedAt: daysAgo(1) }), NOW)).toBe(false);
  });
});

describe('the question on the home page', () => {
  it('shows from the moment they are asked until they answer', () => {
    expect(isReviewAskOpen(null)).toBe(false);
    expect(isReviewAskOpen(state())).toBe(true);
    expect(isReviewAskOpen(state({ lastAskedAt: daysAgo(1), dismissedAt: NOW }))).toBe(false);
    expect(isReviewAskOpen(state({ openedAt: NOW }))).toBe(false);
  });

  it('comes back with the reminder', () => {
    expect(isReviewAskOpen(state({ askCount: 2, lastAskedAt: NOW, dismissedAt: daysAgo(8) }))).toBe(true);
  });
});
