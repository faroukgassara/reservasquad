import { addDays } from 'src/component/opening-calendar/opening-calendar.rules';
import { tunisDayKey } from 'src/component/student/tunis-time';

/** Where a visitor heard about us: the word in the link that brought them. */
export const VISIT_SOURCES = [
  'instagram',
  'facebook',
  'tiktok',
  'google',
  'whatsapp',
  'website',
  'friend',
  'poster',
  'school',
  'passing',
  'other',
] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

export const VISIT_PROFILES = ['students', 'medicine', 'freelancers', 'trainers', 'companies'] as const;
export const VISIT_MOMENTS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;

/** Nobody plans a first visit further ahead than this. */
export const VISIT_DAYS_AHEAD = 90;

/** Digits typed on an Arabic keyboard, as the digits every phone understands. */
const latinDigits = (text: string) => text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));

/** One way of writing a number ("+21620123456"), so the same person is recognised. Null when it cannot be called. */
export function internationalPhone(typed: string): string | null {
  // "+33 (0)6…": the zero between brackets is only for calls inside the country.
  const text = latinDigits(typed).replace('(0)', '').trim();
  if (/[^\d\s+().-]/.test(text)) return null;
  const abroad = /^(\+|00)/.test(text);
  const digits = text.replace(/\D/g, '').replace(/^00/, '');
  const local = digits.length === 11 && digits.startsWith('216') ? digits.slice(3) : digits;
  if (local.length === 8 && !(abroad && local === digits)) return /^[2-57-9]/.test(local) ? `+216${local}` : null;
  return abroad && !digits.startsWith('216') && digits.length >= 9 && digits.length <= 15 ? `+${digits}` : null;
}

/** The number for a wa.me link, from one written by `internationalPhone`. In Tunisia only mobiles (2, 4, 5, 9) are on WhatsApp. */
export function whatsappNumber(phone: string): string | null {
  return /^\+216[^2459]/.test(phone) ? null : phone.slice(1);
}

export function cleanSource(source?: string | null): VisitSource | null {
  const value = source?.trim().toLowerCase();
  if (!value) return null;
  return (VISIT_SOURCES as readonly string[]).includes(value) ? (value as VisitSource) : 'other';
}

/** A real date, from today (in Tunis) to three months ahead. */
export function isAllowedVisitDate(date: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return false;
  const today = tunisDayKey(now);
  return date >= today && date <= addDays(today, VISIT_DAYS_AHEAD);
}
