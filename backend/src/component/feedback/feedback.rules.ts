import { EFeedbackCategory, EFeedbackLocation, EFeedbackStatus } from 'src/generated/prisma/client';

export const FEEDBACK_MESSAGE_MAX = 1000;
export const FEEDBACK_REPLY_MAX = 1000;
/** A student can't open the same report (category + room) twice within this window while it is still open. */
export const FEEDBACK_DUPLICATE_WINDOW_MS = 30 * 60 * 1000;
/** At most this many reports per student per rolling hour. */
export const FEEDBACK_HOURLY_LIMIT = 5;
/** How many of their own reports a student sees. */
export const FEEDBACK_MINE_LIMIT = 20;

/** French labels for the stored notification text (the frontend shows its own translation). */
export const FEEDBACK_CATEGORY_LABELS_FR: Record<EFeedbackCategory, string> = {
  WIFI: 'Wi-Fi',
  NOISE: 'Bruit',
  AIR_CONDITIONING: 'Climatisation',
  CLEANLINESS: 'Propreté',
  EQUIPMENT: 'Équipement',
  OTHER: 'Autre',
};

export const FEEDBACK_LOCATION_LABELS_FR: Record<EFeedbackLocation, string> = {
  SALLE_1: 'Salle 1',
  SALLE_2: 'Salle 2',
  SALLE_3: 'Salle 3',
  BIBLIOTHEQUE: 'Bibliothèque',
  BUVETTE: 'Buvette',
  OPEN_SPACE: 'Open space',
};

/** Trims a free-text field; blank becomes null. */
export function cleanText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * resolvedAt after a status change: set when a report becomes resolved (kept if it already was),
 * cleared when it is reopened.
 */
export function nextResolvedAt(
  previous: { status: EFeedbackStatus; resolvedAt: Date | null },
  nextStatus: EFeedbackStatus,
  now: Date,
): Date | null {
  if (nextStatus !== EFeedbackStatus.RESOLVED) return null;
  return previous.status === EFeedbackStatus.RESOLVED && previous.resolvedAt ? previous.resolvedAt : now;
}

interface SenderFields {
  anonymous: boolean;
  createdBy: { id: string; firstName: string; lastName: string; email: string } | null;
}

/** What admins may see of the sender: nothing at all for an anonymous report. */
export function senderForAdmin(feedback: SenderFields) {
  if (feedback.anonymous || !feedback.createdBy) return null;
  const { firstName, lastName, email } = feedback.createdBy;
  return { name: `${firstName} ${lastName}`.trim(), email };
}
