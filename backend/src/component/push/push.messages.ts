import { EFeedbackCategory, EFeedbackLocation, EFeedbackStatus } from 'src/generated/prisma/client';
import { FEEDBACK_CATEGORY_LABELS_FR, FEEDBACK_LOCATION_LABELS_FR } from '../feedback/feedback.rules';
import { formatSaleNumber } from 'src/component/pos/pos.utils';
import { PushPayload } from './push.rules';

/**
 * Texts of the push notifications students get on their phone (app open or closed).
 * Pure functions: the services decide when to send, these decide what it says.
 */

const POINTS_FORMAT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const BODY_MAX = 140;

/** "12 points", "1,5 point" (French: singular below 2). */
export function formatPointsFr(points: number): string {
  return `${POINTS_FORMAT.format(points)} ${Math.abs(points) >= 2 ? 'points' : 'point'}`;
}

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > BODY_MAX ? `${flat.slice(0, BODY_MAX - 1).trimEnd()}…` : flat;
}

/** To every student, when the wheel is opened or changed. Same tag: the newest replaces the last one. */
export function wheelPush(opened: boolean): PushPayload {
  return {
    title: opened ? '🎡 La roue de la chance est là !' : '🎡 La roue a changé !',
    body: opened ? 'Venez tenter votre chance et gagner des cadeaux.' : 'La roue a été mise à jour : venez la découvrir.',
    url: '/espace/games/wheel',
    tag: 'wheel',
    inboxType: 'STUDENT_ANNOUNCEMENT',
  };
}

/** After a paid purchase at the till. */
export function pointsEarnedPush(orderId: string, points: number, balanceAfter: number): PushPayload {
  return {
    title: `+${formatPointsFr(points)}`,
    body: `Merci pour votre achat ! Nouveau solde : ${formatPointsFr(balanceAfter)}.`,
    url: '/espace/classement',
    tag: `points-${orderId}`,
    inboxType: 'STUDENT_POINTS_EARNED',
  };
}

/** To the inviter, the first time the invited friend earns points. */
export function referralRewardPush(
  friendClientId: string,
  friendFirstName: string | null | undefined,
  points: number,
  balanceAfter: number,
): PushPayload {
  const friend = friendFirstName?.trim() || 'Votre ami(e)';
  return {
    title: `+${formatPointsFr(points)} de parrainage`,
    body: `${friend} a fait son premier achat. Nouveau solde : ${formatPointsFr(balanceAfter)}.`,
    url: '/espace/parrainage',
    tag: `referral-${friendClientId}`,
    inboxType: 'STUDENT_REFERRAL_REWARD',
  };
}

const FEEDBACK_STATUS_TITLES: Record<EFeedbackStatus, string> = {
  NEW: 'Réclamation mise à jour',
  IN_PROGRESS: 'Réclamation prise en charge',
  RESOLVED: 'Réclamation résolue',
};

/**
 * An admin changed the status of the student's réclamation or wrote a reply.
 * Null when there is nothing worth telling (no change, or only a reply removed).
 */
export function feedbackUpdatePush(
  feedback: {
    id: string;
    category: EFeedbackCategory;
    location: EFeedbackLocation | null;
    status: EFeedbackStatus;
    staffReply: string | null;
  },
  changed: { status: boolean; reply: boolean },
): PushPayload | null {
  const newReply = changed.reply && feedback.staffReply ? feedback.staffReply : null;
  if (!changed.status && !newReply) return null;

  const subject = [
    FEEDBACK_CATEGORY_LABELS_FR[feedback.category],
    feedback.location ? FEEDBACK_LOCATION_LABELS_FR[feedback.location] : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    title: changed.status ? FEEDBACK_STATUS_TITLES[feedback.status] : 'Nouvelle réponse à votre réclamation',
    body: newReply ? excerpt(`Réponse : ${newReply}`) : subject,
    url: '/espace/signaler',
    // Each update of the same réclamation replaces the previous notification.
    tag: `feedback-${feedback.id}`,
    inboxType: 'STUDENT_FEEDBACK_UPDATE',
  };
}

/** A presence reward (stamp card, month, streak) just became available to claim. */
export function rewardReadyPush(labels: string[]): PushPayload {
  const body =
    labels.length === 1
      ? `« ${labels[0]} » vous attend : réclamez-la dans l’app, puis récupérez-la à la caisse.`
      : `${labels.length} récompenses vous attendent : réclamez-les dans l’app, puis récupérez-les à la caisse.`;
  return {
    title: 'Récompense disponible 🎁',
    body: excerpt(body),
    url: '/espace/classement',
    tag: 'presence-reward',
    inboxType: 'STUDENT_REWARD_READY',
  };
}

/**
 * 15:00 Tunis: Demi-journée (JOUR) is over — offer Supplément nuit at reception.
 * `dayKey` (YYYY-MM-DD) keeps the push tag unique per day so a restart can replace, not stack.
 */
export function demiJourEndPush(dayKey: string): PushPayload {
  return {
    title: 'Fin de la demi-journée',
    body: 'Votre pass Jour se termine à 15h. Pour rester ce soir, prenez le Supplément nuit à l’accueil.',
    url: '/espace',
    tag: `demi-jour-end-${dayKey}`,
    inboxType: 'STUDENT_DEMI_JOUR_END',
  };
}

const DAY_MONTH_FORMAT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' });

/** The pass ends in `daysLeft` days (0: today is its last day), and nothing is paid after it. */
export function passEndingPush(
  pass: { id: string; productName: string; endDate: Date },
  daysLeft: number,
): PushPayload {
  const lastDay = daysLeft === 0;
  return {
    title: lastDay ? 'Dernier jour de votre pass' : `Votre pass se termine dans ${daysLeft} jours`,
    body: lastDay
      ? `« ${pass.productName} » se termine ce soir. Renouvelez-le dans l’app : le suivant commence demain.`
      : `« ${pass.productName} » est valable jusqu’au ${DAY_MONTH_FORMAT.format(pass.endDate)}. Renouvelez-le dans l’app, sans perdre de jour.`,
    url: '/espace/enter',
    tag: `pass-ending-${pass.id}`,
    inboxType: 'STUDENT_PASS_ENDING',
  };
}

/** The snack bar finished an order placed from the app. */
export function orderReadyPush(order: { id: string; number: number }): PushPayload {
  return {
    title: `Votre commande ${formatSaleNumber(order.number)} est prête`,
    body: 'Venez la chercher et la régler à l’accueil.',
    url: '/espace/buvette',
    tag: `order-ready-${order.id}`,
    inboxType: 'STUDENT_ORDER_READY',
  };
}

/** Staff moved a room the student booked. `when` is "Salle 1, 18 déc., 14:00 à 16:00". */
export function roomMovedPush(bookingId: string, when: string): PushPayload {
  return {
    title: 'Votre réservation a changé',
    body: `Nouvelle réservation : ${when}.`,
    url: '/espace/rooms',
    tag: `room-${bookingId}`,
    inboxType: 'STUDENT_ROOM_CHANGED',
  };
}

/** Staff cancelled a room the student booked. */
export function roomCancelledPush(bookingId: string, when: string, paid: boolean): PushPayload {
  return {
    title: 'Votre réservation est annulée',
    body: paid ? `${when}. Passez à l’accueil pour être remboursé.` : `${when}. Vous n’avez rien à payer.`,
    url: '/espace/rooms',
    tag: `room-${bookingId}`,
    inboxType: 'STUDENT_ROOM_CHANGED',
  };
}
