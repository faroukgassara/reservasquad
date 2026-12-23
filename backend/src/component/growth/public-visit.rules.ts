import type { ESubscriptionUnit } from 'src/generated/prisma/client';
import { round3 } from 'src/component/pos/pos.utils';
import {
  classifyTimedDayPass,
  hoursLabelForWindow,
  isHalfDayPass,
  MORNING_END_HOUR,
} from 'src/component/student/student-pass-windows';

/** OTHER is a pass shown under its own name, because its length or hours are not certain. */
export type PublicPassKind = 'MORNING' | 'EVENING' | 'DAY' | 'LONG' | 'OTHER';

export interface PassProduct {
  id: string;
  name: string;
  price: number;
  subscriptionDuration: number | null;
  subscriptionUnit: ESubscriptionUnit | null;
}

export interface PublicPass {
  id: string;
  name: string;
  price: number;
  kind: PublicPassKind;
  duration: number | null;
  unit: ESubscriptionUnit | null;
  /** What one day costs with a pass of several days. */
  perDay: number | null;
  hours: { from: string; to: string } | null;
}

const DAYS_IN: Record<ESubscriptionUnit, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };
const KIND_OF_WINDOW = { jour: 'MORNING', nuit: 'EVENING', complet: 'DAY' } as const;
const KIND_ORDER: PublicPassKind[] = ['MORNING', 'EVENING', 'DAY', 'LONG', 'OTHER'];

const daysOf = (pass: { duration: number | null; unit: ESubscriptionUnit | null }) =>
  pass.duration && pass.unit ? pass.duration * DAYS_IN[pass.unit] : 0;

export function describePass(product: PassProduct): PublicPass {
  const { id, price, subscriptionDuration: duration, subscriptionUnit: unit } = product;
  const pass: PublicPass = {
    id,
    name: product.name.replace(/^abonnement\s+/i, ''),
    price,
    kind: 'OTHER',
    duration: null,
    unit: null,
    perDay: null,
    hours: null,
  };
  const window = classifyTimedDayPass(product.name, duration, unit);
  if (window && window !== 'supplement') {
    const [opens, to] = hoursLabelForWindow(window).split('–');
    // The door already lets evening passes in at 14:00, but the evening is announced from the end of the morning.
    const from = window === 'nuit' ? `${MORNING_END_HOUR}:00` : opens;
    return { ...pass, kind: KIND_OF_WINDOW[window], hours: { from, to } };
  }
  const days = daysOf({ duration, unit });
  if (days <= 1 || isHalfDayPass(product.name)) return pass;
  return { ...pass, kind: 'LONG', duration, unit, perDay: round3(price / days) };
}

export function sortPasses(passes: PublicPass[]): PublicPass[] {
  return [...passes].sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || daysOf(a) - daysOf(b) || a.price - b.price,
  );
}

/** "Pack Bronze", paid by the year: what a company compares is the price of a month. */
export function companyPack(product: PassProduct) {
  const months = (product.subscriptionDuration ?? 1) * (product.subscriptionUnit === 'YEAR' ? 12 : 1);
  return {
    id: product.id,
    name: product.name.replace(/^pack\s+/i, ''),
    price: product.price,
    perMonth: round3(product.price / months),
  };
}
