import { Prisma } from 'src/generated/prisma/client';
import { DAY_PASS_NUMBER_BASE } from './pos.utils';

/**
 * What was sold, one row for each thing on a till ticket. The only place that decides it: every screen with
 * units or money by product reads it. The words "Sold", "Left on the account", "Refund" and "Closing day" are
 * those of GLOSSARY.md.
 *
 * - "ticketId", "sessionId", "soldAt": the ticket.
 * - "closingDay": null while the session is open. A figure by day or by month needs it.
 * - "productId": null for what is not in the catalogue. "roomId": for a booking, one unit whatever its hours.
 * - "name": the product's name today, the room, or the text of the ticket.
 * - "unitPrice" (before the discount), "discountPct", "taxRate": how it was priced.
 * - "quantity", "amount": what the till took money for, below zero on a refund. Half paid is half sold.
 * - "cost": of that quantity, null when no ticket noted it (a pass, an app order, an invoice, a sale put whole on
 *   the account).
 *
 * Tickets and sessions dated after `now` by mistake are ignored.
 */
export function soldItems(now: Date): Prisma.Sql {
  return Prisma.sql`(
    WITH on_account AS (
      -- What a till line left on the account, and the debt it went to. Until 13 October 2026 it stayed inside
      -- the price of the line, and the debt was a payment of the ticket.
      SELECT "lineId", "creditId", "amount", 0 AS "inside"
      FROM "PosAccountCharge"
      UNION ALL
      SELECT l."id", y."creditId", y."amount" * l."total" / o."total", y."amount" * l."total" / o."total"
      FROM "PosPayment" y
      JOIN "PosOrder" o ON o."id" = y."orderId" AND o."total" <> 0
      JOIN "PosOrderLine" l ON l."orderId" = o."id"
      WHERE y."method" = 'CLIENT_ACCOUNT' AND y."amount" <> 0
    ),
    line AS (
      -- A till line: what the till took, the whole price, and the share the client did not give back.
      SELECT l.*, regexp_replace(l."productName", ' [(]Acompte[)]$', '') AS "label",
             l."total" - COALESCE(owes."inside", 0) AS "taken",
             l."total" + COALESCE(owes."amount" - owes."inside", 0) AS "price",
             1 + COALESCE(back."quantity" / NULLIF(l."quantity", 0), 0) AS "kept"
      FROM "PosOrderLine" l
      LEFT JOIN (
        SELECT "lineId", SUM("amount") AS "amount", SUM("inside") AS "inside" FROM on_account GROUP BY "lineId"
      ) owes ON owes."lineId" = l."id"
      LEFT JOIN (
        SELECT "refundOfLineId", SUM("quantity") AS "quantity" FROM "PosOrderLine" GROUP BY "refundOfLineId"
      ) back ON back."refundOfLineId" = l."id"
    ),
    ticket_debt AS (
      -- A debt left by a ticket: paying it back pays its lines, by what each still owes.
      SELECT a."creditId", a."lineId", COALESCE(
               a."amount" * l."kept" / NULLIF(SUM(a."amount" * l."kept") OVER debt, 0),
               a."amount" / NULLIF(SUM(a."amount") OVER debt, 0)
             ) AS "share"
      FROM on_account a
      JOIN line l ON l."id" = a."lineId"
      WHERE a."creditId" IS NOT NULL AND a."amount" <> 0
      WINDOW debt AS (PARTITION BY a."creditId")
    ),
    other_debt AS (
      -- A debt with no ticket: sold whole on the account, or written by hand. Only its text tells the pass, the
      -- order or the invoice (passDebtLabel, orderDebtLabel, invoiceDebtLabel).
      SELECT d."id", d."deletedAt", d."productId", COALESCE(d."quantity", 1) AS "quantity", d."amount",
             CASE WHEN d."productId" IS NULL THEN COALESCE(pass."id", app_order."id", invoice."id") END AS "documentId"
      FROM "Credit" d
      LEFT JOIN "Subscription" pass ON pass."clientId" = d."clientId" AND pass."number" = COALESCE(
        substring(d."description" from '^Abonnement S([0-9]{1,9}) - ')::int,
        substring(d."description" from '^Abonnement P([0-9]{1,6}) - ')::int + ${DAY_PASS_NUMBER_BASE}::int
      )
      LEFT JOIN "SaleOrder" app_order ON app_order."clientId" = d."clientId"
        AND app_order."number" = substring(d."description" from '^Commande S([0-9]{1,9})$')::int
      LEFT JOIN "Invoice" invoice ON invoice."clientId" = d."clientId" AND invoice."type" = 'INVOICE'
        AND invoice."year" = substring(d."description" from '^Facture FAC/([0-9]{4})/[0-9]{1,9}$')::int
        AND invoice."sequence" = substring(d."description" from '^Facture FAC/[0-9]{4}/([0-9]{1,9})$')::int
    ),
    named_item AS (
      -- An app order paid item by item: the ticket names the item, "Panini" or "2 × Panini", and pays a share of it.
      SELECT l."id" AS "lineId", i."id" AS "itemId",
             l."kept" * COALESCE(l."price" / NULLIF(SUM(i."total") OVER (PARTITION BY l."id"), 0), 1) AS "share"
      FROM line l
      JOIN "SaleOrderLine" i ON i."saleOrderId" = l."saleOrderId"
        AND l."label" = CASE WHEN i."quantity" = 1 THEN '' ELSE i."quantity"::float8::text || ' × ' END || i."productName"
      WHERE l."refundOfLineId" IS NULL
    ),
    order_item AS (
      -- An item of an app order, and the share of it that no ticket has named yet.
      SELECT i.*, GREATEST(0, 1 - COALESCE(SUM(named_item."share"), 0)) AS "left"
      FROM "SaleOrderLine" i
      LEFT JOIN named_item ON named_item."itemId" = i."id"
      GROUP BY i."id"
    ),
    bill AS (
      -- An invoice, and what was settled on its pass or its order instead: often all but the stamp duty.
      SELECT i."id", i."saleOrderId", i."stampDuty", i."total" - i."stampDuty" AS "goods",
             i."amountPaid" - COALESCE(SUM(own."amount"), 0) AS "settled"
      FROM "Invoice" i
      LEFT JOIN (
        SELECT "invoiceId", "price" * "kept" AS "amount" FROM line WHERE "refundOfLineId" IS NULL
        UNION ALL
        SELECT "documentId", "amount" FROM other_debt WHERE "deletedAt" IS NULL
      ) own ON own."invoiceId" = i."id"
      GROUP BY i."id"
    ),
    item AS (
      -- What a pass, an app order or an invoice holds, and the share of each thing that is left to pay with the rest.
      SELECT s."id" AS "documentId", s."id", s."productId", NULL::text AS "roomId", s."productName" AS "name",
             s."unitPrice", ROUND(100 - 100 * s."subtotal" / NULLIF(s."unitPrice", 0), 2) AS "discountPct",
             s."taxRate", 1::numeric AS "quantity", s."total", 1::numeric AS "left"
      FROM "Subscription" s
      UNION ALL
      SELECT i."saleOrderId", i."id", i."productId", room."id", COALESCE(room."name", i."productName"),
             i."unitPrice", i."discountPct", i."taxRate", i."quantity", i."total", i."left"
      FROM order_item i
      LEFT JOIN "Reservation" booking ON booking."saleOrderId" = i."saleOrderId" AND i."productId" IS NULL
      LEFT JOIN "Room" room ON room."id" = booking."roomId"
      UNION ALL
      SELECT i."invoiceId", i."id", i."productId", room."id", COALESCE(room."name", i."productName"),
             i."unitPrice", i."discountPct", i."taxRate", i."quantity", i."total",
             own."left" * COALESCE(GREATEST(0, bill."goods" - bill."settled")
               / NULLIF(SUM(i."total" * own."left") OVER (PARTITION BY bill."id"), 0), 1)
      FROM "InvoiceLine" i
      JOIN bill ON bill."id" = i."invoiceId"
      LEFT JOIN order_item copied ON copied."saleOrderId" = bill."saleOrderId"
        AND copied."sortOrder" = i."sortOrder" AND copied."productName" = i."productName"
      CROSS JOIN LATERAL (SELECT COALESCE(copied."left", 1) AS "left") own
      LEFT JOIN "Reservation" booking ON booking."saleOrderId" = bill."saleOrderId" AND i."productId" IS NULL
      LEFT JOIN "Room" room ON room."id" = booking."roomId"
      UNION ALL
      SELECT "id", "id", NULL, NULL, 'Timbre fiscal', "stampDuty", 0, 0, 1, "stampDuty",
             LEAST(1, GREATEST(0, "goods" + "stampDuty" - "settled") / "stampDuty")
      FROM bill
      WHERE "stampDuty" <> 0
    ),
    paid AS (
      -- What the money of a ticket line is for: the line itself, the one it gives back, or those of a debt.
      SELECT line."id" AS "lineId", line."orderId", line."quantity" AS "lineQuantity",
             line."taken" * COALESCE(ticket_debt."share", 1) AS "amount",
             bought."id" AS "boughtId", bought."label", bought."unitCost", bought."discountPct",
             COALESCE(debt."productId", bought."productId") AS "productId",
             COALESCE(bought."subscriptionId", bought."saleOrderId", bought."invoiceId", debt."documentId") AS "documentId",
             COALESCE(debt."quantity", bought."quantity") AS "quantity",
             COALESCE(debt."amount", bought."price") AS "price",
             CASE WHEN debt."id" IS NULL AND bought."price" = bought."total" THEN bought."unitPrice" END AS "unitPrice"
      FROM line
      LEFT JOIN ticket_debt ON ticket_debt."creditId" = line."creditId"
      JOIN line bought ON bought."id" = COALESCE(ticket_debt."lineId", line."refundOfLineId", line."id")
      LEFT JOIN other_debt debt ON debt."id" = bought."creditId"
    ),
    shared AS (
      -- What the money of a ticket line is for: the item it names, else everything its document holds.
      SELECT paid."orderId", paid."unitCost", paid."label", item."roomId", item."name", item."taxRate",
             COALESCE(item."productId", paid."productId") AS "productId",
             COALESCE(item."unitPrice", paid."unitPrice", ROUND(
               paid."price" / NULLIF(paid."quantity" * (1 - paid."discountPct" / 100), 0), 3
             )) AS "unitPrice",
             COALESCE(item."discountPct", paid."discountPct") AS "discountPct",
             COALESCE(item."quantity", paid."quantity") AS "wholeQuantity",
             COALESCE(item."total", paid."price") AS "wholePrice",
             COALESCE(item."left", 1) AS "left",
             paid."amount" AS "money",
             paid."lineQuantity" / NULLIF(paid."quantity", 0) AS "lineShare",
             SUM(COALESCE(item."total" * item."left", paid."price")) OVER payment AS "allLeft",
             SUM(COALESCE(item."total", paid."price")) OVER payment AS "allPrices",
             COUNT(*) OVER payment AS "things"
      FROM paid
      LEFT JOIN named_item ON named_item."lineId" = paid."boughtId"
      LEFT JOIN item ON item."documentId" = paid."documentId"
        AND (named_item."itemId" IS NULL OR named_item."itemId" = item."id")
      WINDOW payment AS (PARTITION BY paid."lineId", paid."boughtId")
    ),
    sold AS (
      -- Half paid is half sold. The money pays the same share of all that is left to pay. When it was given back and
      -- the rest is paid since, it can be more than what is left: then the same share of the prices.
      SELECT shared.*, "wholeQuantity" * part."share" AS "quantity",
             CASE WHEN "allPrices" = 0 THEN "money" / "things" ELSE "wholePrice" * part."share" END AS "amount"
      FROM shared
      CROSS JOIN LATERAL (SELECT CASE
        WHEN "allPrices" = 0 THEN "lineShare"
        WHEN "allLeft" > 0 AND ABS("money") <= "allLeft" + 0.001 THEN "money" * "left" / "allLeft"
        ELSE "money" / "allPrices"
      END AS "share") part
    )
    SELECT ticket."id" AS "ticketId", ticket."sessionId", ticket."createdAt" AS "soldAt",
           CASE WHEN session."status" = 'CLOSED' AND session."closedAt" <= ${now}
             THEN (session."closedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Tunis')::date END AS "closingDay",
           product."id" AS "productId", sold."roomId", COALESCE(product."name", sold."name", sold."label") AS "name",
           sold."unitPrice", COALESCE(sold."discountPct", 0) AS "discountPct",
           COALESCE(sold."taxRate", product."taxRate", 0) AS "taxRate",
           sold."quantity", sold."amount", sold."quantity" * sold."unitCost" AS "cost"
    FROM sold
    JOIN "PosOrder" ticket ON ticket."id" = sold."orderId" AND ticket."createdAt" <= ${now}
    JOIN "PosSession" session ON session."id" = ticket."sessionId"
    LEFT JOIN "PosProduct" product ON product."id" = sold."productId"
    WHERE ROUND(sold."quantity", 3) <> 0 OR ROUND(sold."amount", 3) <> 0
  )`;
}
