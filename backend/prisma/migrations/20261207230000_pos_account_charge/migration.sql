-- How much of each till line was left on the client account, and on which debt, so that a
-- refund can take exactly that back off the account.
CREATE TABLE "PosAccountCharge" (
    "id" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "creditId" TEXT NOT NULL,
    "amount" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosAccountCharge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PosAccountCharge_lineId_idx" ON "PosAccountCharge"("lineId");
CREATE INDEX "PosAccountCharge_creditId_idx" ON "PosAccountCharge"("creditId");

ALTER TABLE "PosAccountCharge" ADD CONSTRAINT "PosAccountCharge_lineId_fkey"
  FOREIGN KEY ("lineId") REFERENCES "PosOrderLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PosAccountCharge" ADD CONSTRAINT "PosAccountCharge_creditId_fkey"
  FOREIGN KEY ("creditId") REFERENCES "Credit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sales made before this table: their debt is named "Reste ... - Commande <number>" and was
-- saved with the sale. The debt is shared over the sale's lines in proportion to what each cost.
INSERT INTO "PosAccountCharge" ("id", "lineId", "creditId", "amount")
SELECT gen_random_uuid()::text, line."id", debt."id", round(debt."amount" * line."total" / sale."total", 3)
FROM "Credit" debt
JOIN "PosOrder" sale
  ON sale."status" = 'PAID'
 AND sale."creditClientId" = debt."clientId"
 AND sale."total" > 0
 AND debt."description" LIKE 'Reste % - Commande ' ||
     CASE WHEN sale."number" < 10000 THEN lpad(sale."number"::text, 4, '0') ELSE sale."number"::text END
 AND debt."createdAt" BETWEEN sale."createdAt" - interval '1 minute' AND sale."createdAt" + interval '1 minute'
JOIN "PosOrderLine" line ON line."orderId" = sale."id" AND line."total" > 0
WHERE debt."deletedAt" IS NULL;
