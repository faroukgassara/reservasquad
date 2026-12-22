import { BadRequestException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Amount, sumMoney } from 'src/common/utils/money';

export const POS_AUDIT = {
  category: 'POS_CATEGORY',
  product: 'POS_PRODUCT',
  session: 'POS_SESSION',
  settings: 'POS_SETTINGS',
  order: 'POS_ORDER',
  saleOrder: 'SALE_ORDER',
  invoice: 'INVOICE',
  subscription: 'SUBSCRIPTION',
} as const;

/** Student espace notes on Subscription / SaleOrder (not register cash). */
export const ESPACE_ENTER_NOTE = 'ESPACE_ENTER';
export const ESPACE_BUVETTE_NOTE = 'ESPACE_BUVETTE';
/** Fully settled by loyalty points — exclude from cash / money revenue. */
export const ESPACE_REWARD_NOTE = 'ESPACE_REWARD';
/** Fully settled by présence (journalier days) rewards — exclude from cash / money revenue. */
export const ESPACE_PRESENCE_REWARD_NOTE = 'ESPACE_PRESENCE_REWARD';
/** Won on the student wheel — exclude from cash / money revenue. */
export const ESPACE_WHEEL_REWARD_NOTE = 'ESPACE_WHEEL_REWARD';
/** A room booked from the student space: money, collected at the till like any order. */
export const ESPACE_ROOM_NOTE = 'ESPACE_ROOM';

/**
 * Prefix embedded in the student pass-request QR so the till HID scanner
 * can ignore unrelated barcodes. Payload = `${ESPACE_PASS_CLAIM_PREFIX}${token}`.
 */
export const ESPACE_PASS_CLAIM_PREFIX = 'BS-PASS:';
/** How long the student QR stays scannable at reception. */
export const ESPACE_PASS_CLAIM_TTL_MS = 30 * 60 * 1000;

/**
 * Short Digipos-friendly payload for the home / printed membership QR.
 * Prefer this over the long public card URL (dense QR + AZERTY wedge issues).
 * Payload = `${ESPACE_MEMBERSHIP_CARD_PREFIX}${cardToken}`.
 */
export const ESPACE_MEMBERSHIP_CARD_PREFIX = 'BS-CARD:';

const MEMBERSHIP_CARD_UUID =
  /(?:BS-CARD:|subscription-cards\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/** Extract cardToken from BS-CARD:…, a public card URL, or a bare UUID. */
export function extractMembershipCardToken(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = trimmed.match(MEMBERSHIP_CARD_UUID);
  return match?.[1]?.toLowerCase() ?? null;
}

export function membershipCardQrPayload(cardToken: string): string {
  return `${ESPACE_MEMBERSHIP_CARD_PREFIX}${cardToken}`;
}

const RESERVED_NOTE_MARKERS = [
  ESPACE_ENTER_NOTE,
  ESPACE_BUVETTE_NOTE,
  ESPACE_REWARD_NOTE,
  ESPACE_PRESENCE_REWARD_NOTE,
  ESPACE_WHEEL_REWARD_NOTE,
  ESPACE_ROOM_NOTE,
] as const;

/** True when a note is one of the system markers that tag student-space documents. */
export function isReservedNote(note?: string | null): boolean {
  if (!note) return false;
  return RESERVED_NOTE_MARKERS.some((marker) => note === marker || note.startsWith(`${marker}|`));
}

/**
 * A note typed by staff. The markers above decide how a document is counted (for example
 * points-paid documents are left out of cash revenue), so staff text may not reuse them.
 */
export function staffNote(note?: string | null): string | null {
  const trimmed = note?.trim() || null;
  if (trimmed && isReservedNote(trimmed)) {
    throw new BadRequestException('This note is reserved for the student space');
  }
  return trimmed;
}

/** Notes of documents paid with points or given as a reward: no cash came in. */
export const POINTS_SETTLED_NOTES: readonly string[] = [
  ESPACE_REWARD_NOTE,
  ESPACE_PRESENCE_REWARD_NOTE,
  ESPACE_WHEEL_REWARD_NOTE,
];

export function isPointsSettledDocument(note?: string | null): boolean {
  return note != null && POINTS_SETTLED_NOTES.includes(note);
}

/** True when the pass should not earn présence stamps (reward / free day). */
export function isNonEarningPresenceNote(note?: string | null): boolean {
  return (
    note === ESPACE_REWARD_NOTE ||
    note === ESPACE_PRESENCE_REWARD_NOTE ||
    note === ESPACE_WHEEL_REWARD_NOTE ||
    Boolean(note?.startsWith(`${ESPACE_REWARD_NOTE}|`)) ||
    Boolean(note?.startsWith(`${ESPACE_PRESENCE_REWARD_NOTE}|`))
  );
}

export const EPSILON = 0.0005;

export const STAMP_DUTY = 1;

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

const tunisDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Tunis',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Tunisian calendar day of an instant, as a UTC-midnight Date (the shape stored in @db.Date columns). */
export function tunisDateOnly(value: Date): Date {
  return new Date(`${tunisDayFormat.format(value)}T00:00:00.000Z`);
}

/** 'YYYY-MM-DD' filter bound on the Tunisian calendar, the same day a session's daily income entry gets. */
export function toTunisDayKey(input?: string): string | undefined {
  const trimmed = input?.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return undefined;
  return tunisDayFormat.format(date);
}

export function sumBy<T>(items: T[], pick: (item: T) => unknown): number {
  return sumMoney(items.map((item) => (pick(item) ?? 0) as Amount));
}

export function formatOrderNumber(value: number): string {
  return String(value).padStart(4, '0');
}

export function formatSaleNumber(value: number): string {
  return `S${String(value).padStart(5, '0')}`;
}

/** How the till names a debt when a whole order goes on the client's account. Found again by this name. */
export function orderDebtLabel(number: number): string {
  return `Commande ${formatSaleNumber(number)}`;
}

/** One calendar day (demi-journée / journée complet) — not a multi-day abonnement. */
export function isLibraryDayPass(duration: number, unit: string | null | undefined): boolean {
  return duration === 1 && unit === 'DAY';
}

/**
 * Day-pass numbers live above this so they never consume the S##### abonnement sequence.
 * Displayed as P##### (value − base).
 */
export const DAY_PASS_NUMBER_BASE = 9_000_000;

export function formatSubscriptionNumber(value: number): string {
  if (value >= DAY_PASS_NUMBER_BASE) {
    return `P${String(value - DAY_PASS_NUMBER_BASE).padStart(5, '0')}`;
  }
  return `S${String(value).padStart(5, '0')}`;
}

/** How the debt of a pass put on the client account is written. Read back to find that pass. */
export function passDebtLabel(number: number, productName: string): string {
  return `Abonnement ${formatSubscriptionNumber(number)} - ${productName}`;
}

/** Inverse of `formatSubscriptionNumber` for list / till search (`S00347`, `P00012`, `347`). */
export function parseSubscriptionNumberSearch(search: string): number | undefined {
  const trimmed = search.trim();
  const pass = /^p0*(\d+)$/i.exec(trimmed);
  if (pass) {
    const n = Number(pass[1]);
    if (n > 0 && n <= 2_147_483_647 - DAY_PASS_NUMBER_BASE) return DAY_PASS_NUMBER_BASE + n;
    return undefined;
  }
  const digits = trimmed.replace(/^(abn|s)/i, '');
  if (!/^\d+$/.test(digits)) return undefined;
  const n = Number(digits);
  return n <= 2_147_483_647 ? n : undefined;
}

export function formatInvoiceNumber(
  type: 'INVOICE' | 'CREDIT_NOTE',
  year: number | null,
  sequence: number | null,
): string {
  if (year === null || sequence === null) return '/';
  return `${type === 'CREDIT_NOTE' ? 'AV' : 'FAC'}/${year}/${String(sequence).padStart(5, '0')}`;
}

/** The same as `orderDebtLabel`, for an invoice. */
export function invoiceDebtLabel(invoice: {
  type: 'INVOICE' | 'CREDIT_NOTE';
  year: number | null;
  sequence: number | null;
}): string {
  return `Facture ${formatInvoiceNumber(invoice.type, invoice.year, invoice.sequence)}`;
}

/** Prices are tax-excluded: subtotal is HT, total is TTC. */
export function lineAmounts(quantity: number, unitPrice: number, discountPct: number, taxRate: number) {
  const subtotal = round3(quantity * unitPrice * (1 - discountPct / 100));
  const taxAmount = round3((subtotal * taxRate) / 100);
  return { subtotal, taxAmount, total: round3(subtotal + taxAmount) };
}

export interface DocumentLineInput {
  productId?: string | null;
  productName: string;
  description?: string | null;
  quantity: number;
  unitPrice: number;
  discountPct?: number;
  taxRate?: number;
}

export function buildDocumentLines(lines: DocumentLineInput[]) {
  const built = lines.map((line, index) => {
    const discountPct = line.discountPct ?? 0;
    const taxRate = line.taxRate ?? 0;
    return {
      productId: line.productId || null,
      productName: line.productName.trim(),
      description: line.description?.trim() || null,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountPct,
      taxRate,
      sortOrder: index,
      ...lineAmounts(line.quantity, line.unitPrice, discountPct, taxRate),
    };
  });
  return {
    lines: built,
    untaxed: sumBy(built, (l) => l.subtotal),
    taxTotal: sumBy(built, (l) => l.taxAmount),
    total: sumBy(built, (l) => l.total),
  };
}

export function toDateOnly(value: string | Date): Date {
  const date = new Date(value);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Last day covered by a period starting on `start` (inclusive), e.g. 1 month from 07/10 ends 06/11. */
export function periodEnd(start: Date, duration: number, unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'): Date {
  if (unit === 'DAY' || unit === 'WEEK') {
    return addDays(start, duration * (unit === 'WEEK' ? 7 : 1) - 1);
  }
  const months = unit === 'YEAR' ? duration * 12 : duration;
  const target = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return addDays(target, -1);
}

/** Today on the Tunisian calendar, whatever time zone the server runs in. */
export function todayDateOnly(): Date {
  return tunisDateOnly(new Date());
}

export async function validateBody<T extends object>(
  cls: new () => T,
  body: object,
  res: Response,
): Promise<T | null> {
  const dto = plainToInstance(cls, body);
  const errors = await validate(dto as object);
  if (errors.length > 0) {
    res.status(HttpStatus.BAD_REQUEST).json({
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Validation failed',
      errors: errors.map((err) => ({
        field: err.property,
        errors: Object.values(err.constraints || {}),
      })),
    });
    return null;
  }
  return dto;
}

/** A day range for a date column; either end may be left out. Undefined when neither is given. */
export function dateRange(from?: string, to?: string): { gte?: Date; lte?: Date } | undefined {
  if (!from && !to) return undefined;
  return { ...(from && { gte: toDateOnly(from) }), ...(to && { lte: toDateOnly(to) }) };
}
