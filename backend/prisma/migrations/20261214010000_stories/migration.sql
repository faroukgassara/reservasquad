-- Stories in the student space. Additions only; no existing table changes.

-- CreateEnum
CREATE TYPE "EStoryReaction" AS ENUM ('HEART', 'FIRE', 'LAUGH', 'CLAP');

-- CreateEnum
CREATE TYPE "EStoryReportReason" AS ENUM ('SHOWS_ME', 'RUDE', 'OTHER');

-- CreateEnum
CREATE TYPE "EStoryAction" AS ENUM ('ROOMS', 'BUVETTE', 'WHEEL', 'PASSES');

-- AlterEnum
ALTER TYPE "ENotificationType" ADD VALUE IF NOT EXISTS 'STUDENT_STORY_REPORTED';

-- CreateTable
CREATE TABLE "Story" (
    "id" TEXT NOT NULL,
    "authorClientId" TEXT,
    "createdById" TEXT,
    "fileName" TEXT NOT NULL,
    "caption" TEXT,
    "action" "EStoryAction",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryView" (
    "storyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reaction" "EStoryReaction",

    CONSTRAINT "StoryView_pkey" PRIMARY KEY ("storyId","clientId")
);

-- CreateTable
CREATE TABLE "StoryReport" (
    "storyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "reason" "EStoryReportReason" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),

    CONSTRAINT "StoryReport_pkey" PRIMARY KEY ("storyId","clientId")
);

-- CreateTable
CREATE TABLE "StoryMute" (
    "clientId" TEXT NOT NULL,
    "mutedClientId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoryMute_pkey" PRIMARY KEY ("clientId","mutedClientId")
);

-- CreateTable
CREATE TABLE "StorySettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "studentsCanPost" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,

    CONSTRAINT "StorySettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryMember" (
    "clientId" TEXT NOT NULL,
    "rulesAcceptedAt" TIMESTAMP(3),
    "blockedAt" TIMESTAMP(3),

    CONSTRAINT "StoryMember_pkey" PRIMARY KEY ("clientId")
);

-- CreateIndex
CREATE INDEX "Story_expiresAt_idx" ON "Story"("expiresAt");

-- CreateIndex
CREATE INDEX "Story_authorClientId_createdAt_idx" ON "Story"("authorClientId", "createdAt");

-- CreateIndex
CREATE INDEX "StoryView_clientId_idx" ON "StoryView"("clientId");

-- CreateIndex
CREATE INDEX "StoryReport_clientId_idx" ON "StoryReport"("clientId");

-- CreateIndex
CREATE INDEX "StoryMute_mutedClientId_idx" ON "StoryMute"("mutedClientId");

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_authorClientId_fkey" FOREIGN KEY ("authorClientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryView" ADD CONSTRAINT "StoryView_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryView" ADD CONSTRAINT "StoryView_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryReport" ADD CONSTRAINT "StoryReport_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryReport" ADD CONSTRAINT "StoryReport_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryMute" ADD CONSTRAINT "StoryMute_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryMute" ADD CONSTRAINT "StoryMute_mutedClientId_fkey" FOREIGN KEY ("mutedClientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryMember" ADD CONSTRAINT "StoryMember_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

