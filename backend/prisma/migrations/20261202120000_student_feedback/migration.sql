-- Student reports ("Wi-Fi down", noise, air conditioning…) sent from the student space and handled by admins.

-- CreateEnum
CREATE TYPE "EFeedbackCategory" AS ENUM ('WIFI', 'NOISE', 'AIR_CONDITIONING', 'CLEANLINESS', 'EQUIPMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "EFeedbackStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'RESOLVED');

-- AlterEnum
ALTER TYPE "ENotificationType" ADD VALUE 'STUDENT_FEEDBACK_SUBMITTED';

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "category" "EFeedbackCategory" NOT NULL,
    "message" TEXT,
    "roomId" TEXT,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "status" "EFeedbackStatus" NOT NULL DEFAULT 'NEW',
    "staffReply" TEXT,
    "createdById" TEXT NOT NULL,
    "handledById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Feedback_status_createdAt_idx" ON "Feedback"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Feedback_createdById_createdAt_idx" ON "Feedback"("createdById", "createdAt");

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

