-- Points become fractional: 1 DT paid earns 1 point (1.7 DT -> 1.7 pts),
-- and 1 point is worth 0.25 DT when redeeming. Existing whole-number values are kept as-is.

-- AlterTable
ALTER TABLE "CreditClient" ALTER COLUMN "pointsBalance" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "StudentPointLedger" ALTER COLUMN "delta" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "balanceAfter" SET DATA TYPE DECIMAL(12,3);
