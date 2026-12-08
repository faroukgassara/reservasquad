import { round3 } from './pos.utils';

/**
 * Which part of a payment earns loyalty points, as a share from 0 (nothing) to 1 (all of it).
 * Each product says whether it earns (`eligibleForPoints`). Anything with no product behind it
 * (a free-text line, a debt typed by hand) earns, as it always has.
 */
type ProductFlag = { eligibleForPoints: boolean } | null | undefined;
type Amount = { toString(): string } | number;

const clamp = (share: number) => Math.min(1, Math.max(0, share));

export function productShare(product: ProductFlag): number {
  return product?.eligibleForPoints === false ? 0 : 1;
}

/** A sale order or invoice: the eligible part of its lines. */
export function linesShare(lines: { total: Amount; product?: ProductFlag }[]): number {
  let all = 0;
  let eligible = 0;
  for (const line of lines) {
    const total = Number(line.total);
    all += total;
    eligible += total * productShare(line.product);
  }
  return all > 0 ? clamp(eligible / all) : 1;
}

/**
 * What is still unpaid on a document whose items can be paid one by one: the eligible money not
 * yet collected, over the money not yet collected. So paying an eligible item first leaves a rest
 * that earns nothing on the other one. Money paid outside the till (on the account, in the back
 * office) counts as a mix in the document's own proportion.
 */
export function remainingShare(
  document: { total: Amount; amountPaid: Amount },
  share: number,
  tillLines: { total: Amount; pointsAmount: Amount | null }[],
): number {
  const total = Number(document.total);
  const remaining = round3(total - Number(document.amountPaid));
  if (remaining <= 0 || share === 0 || share === 1) return share;
  let tillPaid = 0;
  let tillEligible = 0;
  for (const line of tillLines) {
    tillPaid += Number(line.total);
    tillEligible += Number(line.pointsAmount ?? line.total);
  }
  const eligiblePaid = tillEligible + Math.max(0, Number(document.amountPaid) - tillPaid) * share;
  return clamp((total * share - eligiblePaid) / remaining);
}

/** A debt being paid back: what was frozen when it was made, else its product, else all of it. */
export function creditShare(credit: { pointsShare: Amount | null; product?: ProductFlag }): number {
  return credit.pointsShare === null || credit.pointsShare === undefined
    ? productShare(credit.product)
    : clamp(Number(credit.pointsShare));
}

/** Rounded for the `pointsShare` column. */
export function storedShare(share: number): number {
  return Math.round(clamp(share) * 1_000_000) / 1_000_000;
}
