/**
 * What a student may see of their own credit (dette): read-only. Staff-only fields — payment notes,
 * till links, audit data — are left out on purpose.
 */

type DecimalLike = { toString(): string } | number | string;

export interface StudentCreditSource {
  id: string;
  date: Date;
  amount: DecimalLike;
  description: string | null;
  quantity: DecimalLike | null;
  product: { name: string } | null;
  payments: { id: string; date: Date; amount: DecimalLike }[];
}

export interface StudentCreditLine {
  id: string;
  date: Date;
  label: string | null;
  quantity: number | null;
  amount: number;
  paid: number;
  remaining: number;
  payments: { id: string; date: Date; amount: number }[];
}

export interface StudentCreditView {
  totalCredit: number;
  totalPaid: number;
  remaining: number;
  credits: StudentCreditLine[];
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: DecimalLike) => Number(value.toString());

/** Lines still owed come first (oldest debt on top); settled lines follow, newest first. */
export function toStudentCreditView(credits: StudentCreditSource[]): StudentCreditView {
  const lines = credits.map((credit): StudentCreditLine => {
    const amount = round2(num(credit.amount));
    const paid = round2(credit.payments.reduce((sum, payment) => sum + num(payment.amount), 0));
    return {
      id: credit.id,
      date: credit.date,
      label: credit.description?.trim() || credit.product?.name || null,
      quantity: credit.quantity == null ? null : num(credit.quantity),
      amount,
      paid,
      remaining: round2(amount - paid),
      payments: credit.payments.map((payment) => ({
        id: payment.id,
        date: payment.date,
        amount: round2(num(payment.amount)),
      })),
    };
  });

  const open = lines.filter((line) => line.remaining > 0).sort((a, b) => a.date.getTime() - b.date.getTime());
  const settled = lines.filter((line) => line.remaining <= 0).sort((a, b) => b.date.getTime() - a.date.getTime());

  return {
    totalCredit: round2(lines.reduce((sum, line) => sum + line.amount, 0)),
    totalPaid: round2(lines.reduce((sum, line) => sum + line.paid, 0)),
    remaining: round2(lines.reduce((sum, line) => sum + line.remaining, 0)),
    credits: [...open, ...settled],
  };
}
