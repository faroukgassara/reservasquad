import { BadRequestException } from '@nestjs/common';
import type { EStoryReportReason } from 'src/generated/prisma/client';

const HOUR_MS = 3_600_000;
export const STORY_LIFE_MS = 24 * HOUR_MS;
/** Staff can look at a story this long after it ends. One of the centre, or a deleted one, then goes for good. */
export const STORY_KEEP_MS = 7 * 24 * HOUR_MS;
/** In the archive of the student who posted it. */
export const ARCHIVE_KEEP_MS = 365 * 24 * HOUR_MS;
export const STORIES_PER_DAY = 5;
export const CAPTION_MAX = 120;
/** Different students, unless the story shows the person who reports it. */
const REPORTS_TO_HIDE = 2;
/** Phones send 1080 px; far more could exhaust the memory of the phones that open it. */
const MAX_SIDE = 4096;

export function hidesStory(openReports: EStoryReportReason[]): boolean {
  return openReports.includes('SHOWS_ME') || openReports.length >= REPORTS_TO_HIDE;
}

/** What other students read: never the full name. */
export function publicName(person: { firstName: string; lastName: string }): string {
  const initial = person.lastName.trim().charAt(0).toUpperCase();
  return initial ? `${person.firstName.trim()} ${initial}.` : person.firstName.trim();
}

export function cleanCaption(text: string | null | undefined): string | null {
  const lines = (text ?? '').split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim());
  return lines.filter(Boolean).join('\n') || null;
}

function refuse(): never {
  throw new BadRequestException('This photo cannot be used');
}

/** Segments that only describe the picture: colours (ICC, Adobe) and the basic header. */
function isKept(marker: number, body: Buffer): boolean {
  if (marker === 0xfe) return false;
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe0) return body.subarray(0, 5).toString('latin1') === 'JFIF\0';
  if (marker === 0xe2) return body.subarray(0, 11).toString('latin1') === 'ICC_PROFILE';
  return marker === 0xee;
}

const isSize = (marker: number) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);

/**
 * The same JPEG without what phones hide in it (place, date, phone model, notes, a joined video).
 * Walks the file piece by piece: anything that is not a whole, reasonable JPEG is refused.
 */
export function cleanJpeg(file: Buffer): Buffer {
  if (file.length < 4 || file.readUInt16BE(0) !== 0xffd8) refuse();
  const kept: Buffer[] = [file.subarray(0, 2)];
  let at = 2;
  let sized = false;
  let scanned = false;
  while (at + 2 <= file.length) {
    if (file[at] !== 0xff) refuse();
    const marker = file[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xd9) {
      if (!sized || !scanned) refuse();
      kept.push(file.subarray(at, at + 2));
      return Buffer.concat(kept);
    }
    if (at + 4 > file.length) refuse();
    const end = at + 2 + file.readUInt16BE(at + 2);
    if (end > file.length || end < at + 4) refuse();
    const body = file.subarray(at + 4, end);
    if (isSize(marker)) {
      if (body.length < 6) refuse();
      const height = body.readUInt16BE(1);
      const width = body.readUInt16BE(3);
      if (!width || !height || width > MAX_SIDE || height > MAX_SIDE) refuse();
      sized = true;
    }
    if (isKept(marker, body)) kept.push(file.subarray(at, end));
    at = end;
    if (marker === 0xda) {
      // The picture itself runs until the next real marker (FF00 and the restart marks belong to it).
      while (at + 1 < file.length && !(file[at] === 0xff && file[at + 1] !== 0 && !(file[at + 1] >= 0xd0 && file[at + 1] <= 0xd7))) at += 1;
      kept.push(file.subarray(end, at));
      scanned = true;
    }
  }
  return refuse();
}
