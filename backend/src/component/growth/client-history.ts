import { PrismaService } from 'src/prisma/prisma.service';
import { round3 } from '../pos/pos.utils';
import { clientPurchases } from './client-purchases';

export interface ClientHistory {
  spent: number;
  /** Days in Tunis, "2026-12-22": the first purchase, then the last purchase or scan at the door. */
  firstDay: string | null;
  lastDay: string | null;
  /** The last day of the last pass: later than today while one is running. */
  passUntil: string | null;
}

type Row = { spent: unknown; firstDay: Date | null; boughtOn: Date | null; scannedOn: Date | null; passUntil: Date | null };

/** What to know first about a client: is this a regular, since when, and is there a pass now. */
export async function clientHistory(
  prisma: Pick<PrismaService, '$queryRaw'>,
  clientId: string,
  now: Date = new Date(),
): Promise<ClientHistory> {
  const [row] = await prisma.$queryRaw<Row[]>`
    SELECT sum(p."amount") AS "spent", min(p."day") AS "firstDay", max(p."day") AS "boughtOn",
           (SELECT max(d."day") FROM "StudentPresenceDay" d WHERE d."clientId" = ${clientId}) AS "scannedOn",
           (SELECT max(s."endDate") FROM "Subscription" s
             WHERE s."clientId" = ${clientId} AND s."deletedAt" IS NULL AND s."status" = 'ACTIVE') AS "passUntil"
    FROM ${clientPurchases(now)} p WHERE p."clientId" = ${clientId}`;
  const key = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
  return {
    spent: round3(Number(row.spent ?? 0)),
    firstDay: key(row.firstDay),
    lastDay: [key(row.boughtOn), key(row.scannedOn)].filter((day) => day !== null).sort().pop() ?? null,
    passUntil: key(row.passUntil),
  };
}
