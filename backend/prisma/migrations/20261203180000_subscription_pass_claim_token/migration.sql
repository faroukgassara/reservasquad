-- One-time QR token for student "Demander ce pass" → caisse HID scan.
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "claimToken" TEXT;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "claimTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "claimTokenUsedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_claimToken_key" ON "Subscription"("claimToken");
CREATE INDEX IF NOT EXISTS "Subscription_claimToken_idx" ON "Subscription"("claimToken");
