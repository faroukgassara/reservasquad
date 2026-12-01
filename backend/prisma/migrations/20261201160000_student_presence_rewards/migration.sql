-- CreateEnum
CREATE TYPE "EPresenceTrack" AS ENUM ('STAMP', 'MONTHLY', 'STREAK');

-- CreateTable
CREATE TABLE "StudentPresenceDay" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "subscriptionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentPresenceDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPresenceClaim" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "track" "EPresenceTrack" NOT NULL,
    "tierKey" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "rewardKind" TEXT NOT NULL,
    "productId" TEXT,
    "label" TEXT,
    "refType" TEXT,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentPresenceClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PresenceRewardSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "stampTiers" JSONB NOT NULL DEFAULT '[]',
    "monthlyTiers" JSONB NOT NULL DEFAULT '[]',
    "streakTiers" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,

    CONSTRAINT "PresenceRewardSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentPresenceDay_clientId_day_idx" ON "StudentPresenceDay"("clientId", "day");

-- CreateIndex
CREATE INDEX "StudentPresenceDay_day_idx" ON "StudentPresenceDay"("day");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPresenceDay_clientId_day_key" ON "StudentPresenceDay"("clientId", "day");

-- CreateIndex
CREATE INDEX "StudentPresenceClaim_clientId_track_idx" ON "StudentPresenceClaim"("clientId", "track");

-- CreateIndex
CREATE INDEX "StudentPresenceClaim_createdAt_idx" ON "StudentPresenceClaim"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPresenceClaim_clientId_track_tierKey_periodKey_key" ON "StudentPresenceClaim"("clientId", "track", "tierKey", "periodKey");

-- AddForeignKey
ALTER TABLE "StudentPresenceDay" ADD CONSTRAINT "StudentPresenceDay_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPresenceClaim" ADD CONSTRAINT "StudentPresenceClaim_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "PresenceRewardSettings" ("id", "enabled", "stampTiers", "monthlyTiers", "streakTiers", "updatedAt")
VALUES ('default', true, '[]', '[]', '[]', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
