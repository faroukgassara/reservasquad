import { BadRequestException } from '@nestjs/common';
import { parseTunisWallClock } from '../student/tunis-time';

/** A scheduled announcement goes out at least this far ahead, and at most this far. */
export const SCHEDULE_MIN_AHEAD_MS = 5 * 60_000;
export const SCHEDULE_MAX_AHEAD_MS = 60 * 24 * 3_600_000;

/**
 * "YYYY-MM-DDTHH:mm" read as Tunis wall-clock time (whatever the admin's browser zone),
 * checked to be between 5 minutes and 60 days from now.
 */
export function parseScheduledFor(value: string, now: Date): Date {
  const at = parseTunisWallClock(value);
  if (!at) throw new BadRequestException('Invalid date and time');
  const ahead = at.getTime() - now.getTime();
  if (ahead < SCHEDULE_MIN_AHEAD_MS) throw new BadRequestException('Choose a time at least 5 minutes from now');
  if (ahead > SCHEDULE_MAX_AHEAD_MS) throw new BadRequestException('Choose a time within the next 60 days');
  return at;
}

/** Admin announcements: short push notifications sent by hand to clients. */
export const ANNOUNCEMENT_TITLE_MAX = 60;
export const ANNOUNCEMENT_BODY_MAX = 180;

/** Student-space page opened when the notification is tapped: only these, never a free URL. */
export const ANNOUNCEMENT_PAGES = {
  HOME: '/espace',
  CLASSEMENT: '/espace/classement',
  BUVETTE: '/espace/buvette',
  GAMES: '/espace/games',
  PARRAINAGE: '/espace/parrainage',
  SIGNALER: '/espace/signaler',
  PROFIL: '/espace/profil',
} as const;

export type AnnouncementPage = keyof typeof ANNOUNCEMENT_PAGES;
export type AnnouncementAudience = 'ALL' | 'SELECTED';

export interface Recipient {
  clientId: string;
  userId: string;
}

export function normalizeAnnouncement(input: { title: string; body: string; page: AnnouncementPage }): {
  title: string;
  body: string;
  url: string;
} {
  const title = input.title.replace(/\s+/g, ' ').trim();
  const body = input.body.trim();
  if (!title) throw new BadRequestException('Title is required');
  if (!body) throw new BadRequestException('Message is required');
  if (title.length > ANNOUNCEMENT_TITLE_MAX) {
    throw new BadRequestException(`Title is limited to ${ANNOUNCEMENT_TITLE_MAX} characters`);
  }
  if (body.length > ANNOUNCEMENT_BODY_MAX) {
    throw new BadRequestException(`Message is limited to ${ANNOUNCEMENT_BODY_MAX} characters`);
  }
  if (!Object.prototype.hasOwnProperty.call(ANNOUNCEMENT_PAGES, input.page)) {
    throw new BadRequestException('Unknown page');
  }
  return { title, body, url: ANNOUNCEMENT_PAGES[input.page] };
}

/**
 * Who gets the announcement, out of the clients that can receive one. Chosen ids that aren't
 * reachable (deleted, no account, no phone) are skipped; a client chosen twice gets it once.
 */
export function pickRecipients(
  reachable: Recipient[],
  audience: AnnouncementAudience,
  selectedIds?: string[],
): Recipient[] {
  if (audience === 'ALL') return reachable;
  if (!selectedIds || selectedIds.length === 0) {
    throw new BadRequestException('Choose at least one client');
  }
  const chosen = new Set(selectedIds);
  return reachable.filter((recipient) => chosen.has(recipient.clientId));
}
