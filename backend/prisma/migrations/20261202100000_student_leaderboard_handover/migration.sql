-- Leaderboard opt-in: students are anonymous to other students until they switch this on.
ALTER TABLE "CreditClient" ADD COLUMN "leaderboardVisible" BOOLEAN NOT NULL DEFAULT false;

-- Student-space reward orders (paid with points or attendance) now wait at the till until staff
-- hand the items over.
ALTER TABLE "SaleOrder" ADD COLUMN "handedOverAt" TIMESTAMP(3);

-- Reward orders from before this change were handled outside the till: treat those older than a
-- day as handed over, so the till only lists recent ones for staff to confirm.
UPDATE "SaleOrder"
SET "handedOverAt" = COALESCE("confirmedAt", "createdAt")
WHERE "note" IN ('ESPACE_REWARD', 'ESPACE_PRESENCE_REWARD')
  AND "handedOverAt" IS NULL
  AND "createdAt" < NOW() - INTERVAL '1 day';
