-- AlterTable
ALTER TABLE "CreditClient" ADD COLUMN "espaceToken" TEXT;

-- Backfill existing clients
UPDATE "CreditClient" SET "espaceToken" = gen_random_uuid()::text WHERE "espaceToken" IS NULL;

-- Enforce uniqueness + not null
ALTER TABLE "CreditClient" ALTER COLUMN "espaceToken" SET NOT NULL;
CREATE UNIQUE INDEX "CreditClient_espaceToken_key" ON "CreditClient"("espaceToken");
