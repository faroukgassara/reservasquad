-- CreateEnum
CREATE TYPE "EAnnouncementStatus" AS ENUM ('SCHEDULED', 'SENDING', 'SENT', 'CANCELLED');

-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "scheduledAt" TIMESTAMP(3),
ADD COLUMN     "sentAt" TIMESTAMP(3),
ADD COLUMN     "status" "EAnnouncementStatus" NOT NULL DEFAULT 'SENT',
ADD COLUMN     "targetClientIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE INDEX "Announcement_status_scheduledAt_idx" ON "Announcement"("status", "scheduledAt");


-- Announcements sent before scheduling existed: their send time is their creation time.
UPDATE "Announcement" SET "sentAt" = "createdAt" WHERE "sentAt" IS NULL AND "status" = 'SENT';
