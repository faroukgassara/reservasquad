const DAY_MS = 24 * 60 * 60 * 1000;

/** By the third visit a student knows the place. */
export const REVIEW_MIN_VISITS = 3;
/** One reminder, on a later visit. */
export const REVIEW_REMIND_AFTER_MS = 7 * DAY_MS;
/** After the reminder, silence for about six months. */
export const REVIEW_REST_MS = 183 * DAY_MS;

export interface ReviewAskState {
  askCount: number;
  lastAskedAt: Date | null;
  dismissedAt: Date | null;
  openedAt: Date | null;
}

/**
 * Whether to ask a student who came today. Nothing here looks at whether they are happy:
 * Google forbids asking only satisfied customers.
 */
export function shouldAskForReview(visits: number, state: ReviewAskState | null, now: Date): boolean {
  if (visits < REVIEW_MIN_VISITS) return false;
  if (!state) return true;
  if (state.openedAt) return false;
  if (!state.lastAskedAt) return true;
  const wait = state.askCount % 2 === 1 ? REVIEW_REMIND_AFTER_MS : REVIEW_REST_MS;
  return now.getTime() - state.lastAskedAt.getTime() >= wait;
}

/** The question stays on the home page until the student answers it, one way or the other. */
export function isReviewAskOpen(state: ReviewAskState | null): boolean {
  if (!state?.lastAskedAt || state.openedAt) return false;
  return !state.dismissedAt || state.dismissedAt < state.lastAskedAt;
}
