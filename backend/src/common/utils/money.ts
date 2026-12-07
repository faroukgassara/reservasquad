import { Prisma } from 'src/generated/prisma/client';

/** The dinar has three decimals (millimes); every money column and total keeps all three. */
export type Amount = Prisma.Decimal | number | string;

export function roundMoney(value: Amount): number {
  return new Prisma.Decimal(value).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

/** Adds amounts exactly (no binary floating point drift), then keeps the millimes. */
export function sumMoney(values: Amount[]): number {
  return roundMoney(values.reduce<Prisma.Decimal>((sum, value) => sum.plus(value), new Prisma.Decimal(0)));
}
