-- Loyalty points eligibility per product. Additive only: existing products stay eligible,
-- and existing till lines and debts (NULL) keep earning on their full amount.
ALTER TABLE "PosProduct" ADD COLUMN "eligibleForPoints" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PosOrderLine" ADD COLUMN "pointsAmount" DECIMAL(12,3);
ALTER TABLE "Credit" ADD COLUMN "pointsShare" DECIMAL(7,6);
