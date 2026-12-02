import { BadRequestException } from '@nestjs/common';
import sanitizeHtml = require('sanitize-html');
import { sanitizeNewsletterBody } from '../newsletter/newsletter.service';
import { parseTunisWallClock } from '../student/tunis-time';

/** Pop-up messages shown in the student app between a start and an end date. */
export const IN_APP_TITLE_MAX = 80;
export const IN_APP_BODY_MAX = 20_000;
export const IN_APP_DEFAULT_DAYS = 14;
export const IN_APP_MAX_DAYS = 180;
const MIN_START_AHEAD_MS = 5 * 60_000;
const MIN_DURATION_MS = 60 * 60_000;
const DAY_MS = 24 * 3_600_000;

export type MessageState = 'SCHEDULED' | 'LIVE' | 'ENDED';

function parseOrThrow(value: string): Date {
  const at = parseTunisWallClock(value);
  if (!at) throw new BadRequestException('Invalid date and time');
  return at;
}

/**
 * Start (now, or a Tunis time at least 5 minutes ahead) and end (a Tunis time between 1 hour
 * and 180 days after the start).
 */
export function resolveMessageWindow(
  input: { startsFor?: string; endsFor: string },
  now: Date,
): { startsAt: Date; endsAt: Date } {
  const startsAt = input.startsFor ? parseOrThrow(input.startsFor) : now;
  if (input.startsFor && startsAt.getTime() - now.getTime() < MIN_START_AHEAD_MS) {
    throw new BadRequestException('Choose a start at least 5 minutes from now');
  }
  const endsAt = parseOrThrow(input.endsFor);
  const duration = endsAt.getTime() - startsAt.getTime();
  if (duration < MIN_DURATION_MS) throw new BadRequestException('The end must be at least 1 hour after the start');
  if (duration > IN_APP_MAX_DAYS * DAY_MS) {
    throw new BadRequestException(`A message can stay up for ${IN_APP_MAX_DAYS} days at most`);
  }
  return { startsAt, endsAt };
}

/**
 * Second pass for HTML shown inside the app (unlike e-mails): no `class`, or text pasted from a
 * web page could bring the app's own CSS (full-screen overlays, hidden…) and trap students.
 * Everything else was already filtered by the newsletter rules.
 */
function dropClasses(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: false,
    allowedAttributes: false,
    transformTags: {
      '*': (tagName, attribs) => {
        const { class: _dropped, ...rest } = attribs;
        return { tagName, attribs: rest };
      },
    },
  });
}

/** Safe HTML (newsletter rules, minus classes); refuses content with neither text nor an image. */
export function cleanMessageBody(html: string): string {
  const clean = dropClasses(sanitizeNewsletterBody(html ?? '')).trim();
  if (clean.length > IN_APP_BODY_MAX) throw new BadRequestException('The message is too long');
  const text = clean
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .trim();
  if (!text && !/<img\b/i.test(clean)) throw new BadRequestException('The message is empty');
  return clean;
}

export function messageState(
  row: { startsAt: Date; endsAt: Date; withdrawnAt: Date | null },
  now: Date,
): MessageState {
  if (row.withdrawnAt || row.endsAt.getTime() <= now.getTime()) return 'ENDED';
  if (row.startsAt.getTime() > now.getTime()) return 'SCHEDULED';
  return 'LIVE';
}

export function isAddressedTo(
  row: { audience: 'ALL' | 'SELECTED'; targetClientIds: string[] },
  clientId: string,
): boolean {
  return row.audience === 'ALL' || row.targetClientIds.includes(clientId);
}
