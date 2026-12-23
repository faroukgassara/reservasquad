import { Prisma } from 'src/generated/prisma/client';
import { POINTS_SETTLED_NOTES } from '../pos/pos.utils';

/** Left on the account when a pass was sold: see "passDebtLabel" and "invoiceDebtLabel". */
const OWED_FOR_A_PASS = Prisma.sql`(
  coalesce(d."description", '') ~ '^Abonnement [SP][0-9]+ - '
  OR EXISTS (
    SELECT 1 FROM "Invoice" i
    WHERE i."clientId" = d."clientId" AND i."subscriptionId" IS NOT NULL
      AND d."description" = 'Facture FAC/' || i."year" || '/' || lpad(i."sequence"::text, 5, '0')
  )
)`;

/**
 * What known clients bought: "clientId", "boughtAt" (the moment), "day" (the business day in Tunis) and "amount".
 *
 * Each thing counts once, when it is bought, paid or left on the account; paying a debt back is not a purchase.
 * - A pass holds all that was put on it, so its till lines, invoices and debts are left out. Won or paid with
 *   points, it is written as paid but no money came in: its amount is 0.
 * - A till line counts with what it left on the account, less what was refunded.
 * - A debt counts by itself when no sale holds it: sold wholly on the account, or written by hand. The sales
 *   made until October 2026 held the whole price, and tied the debt to their payment.
 * Sales dated in the future by mistake are ignored.
 */
export function clientPurchases(now: Date): Prisma.Sql {
  return Prisma.sql`(
    SELECT s."clientId", s."createdAt" AS "boughtAt",
           LEAST((s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Tunis')::date, s."startDate") AS "day",
           CASE WHEN s."note" IN (${Prisma.join([...POINTS_SETTLED_NOTES])}) THEN 0 ELSE s."amountPaid" END AS "amount"
    FROM "Subscription" s
    WHERE s."deletedAt" IS NULL AND s."status" = 'ACTIVE' AND s."createdAt" <= ${now}
    UNION ALL
    SELECT o."creditClientId", o."createdAt",
           (o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Tunis')::date,
           (l."total" + coalesce(owed."amount", 0)) * (1 - coalesce(back."quantity" / nullif(l."quantity", 0), 0))
    FROM "PosOrderLine" l
    JOIN "PosOrder" o ON o."id" = l."orderId"
    LEFT JOIN "Invoice" i ON i."id" = l."invoiceId"
    LEFT JOIN (
      SELECT a."lineId", sum(a."amount") AS "amount"
      FROM "PosAccountCharge" a JOIN "Credit" d ON d."id" = a."creditId" AND d."deletedAt" IS NULL
      GROUP BY a."lineId"
    ) owed ON owed."lineId" = l."id"
    LEFT JOIN (
      SELECT r."refundOfLineId" AS "lineId", -sum(r."quantity") AS "quantity"
      FROM "PosOrderLine" r WHERE r."refundOfLineId" IS NOT NULL
      GROUP BY r."refundOfLineId"
    ) back ON back."lineId" = l."id"
    WHERE o."creditClientId" IS NOT NULL AND o."createdAt" <= ${now}
      AND l."creditId" IS NULL AND l."subscriptionId" IS NULL AND i."subscriptionId" IS NULL
      AND l."refundOfLineId" IS NULL AND back."quantity" IS DISTINCT FROM l."quantity"
    UNION ALL
    SELECT d."clientId", d."createdAt",
           LEAST((d."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Tunis')::date, d."date"),
           d."amount"
    FROM "Credit" d
    WHERE d."deletedAt" IS NULL AND d."createdAt" <= ${now} AND NOT ${OWED_FOR_A_PASS}
      AND NOT EXISTS (SELECT 1 FROM "PosAccountCharge" a WHERE a."creditId" = d."id")
      AND NOT EXISTS (SELECT 1 FROM "PosPayment" y WHERE y."creditId" = d."id")
  )`;
}
