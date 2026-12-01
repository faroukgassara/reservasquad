-- AlterEnum
ALTER TYPE "ERole" ADD VALUE 'STUDENT';

-- CreateEnum
CREATE TYPE "EStudentPointReason" AS ENUM ('POS_PURCHASE', 'REDEMPTION', 'ADJUSTMENT');

-- AlterTable User
ALTER TABLE "User" ADD COLUMN "creditClientId" TEXT;

-- AlterTable CreditClient
ALTER TABLE "CreditClient" ADD COLUMN "pointsBalance" INTEGER NOT NULL DEFAULT 0;

-- AlterTable PosSettings
ALTER TABLE "PosSettings" ADD COLUMN "studentProgramStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "StudentPointLedger" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" "EStudentPointReason" NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentPointLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_creditClientId_key" ON "User"("creditClientId");

-- CreateIndex
CREATE INDEX "CreditClient_email_idx" ON "CreditClient"("email");

-- CreateIndex
CREATE INDEX "CreditClient_phone_idx" ON "CreditClient"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPointLedger_reason_refType_refId_key" ON "StudentPointLedger"("reason", "refType", "refId");

-- CreateIndex
CREATE INDEX "StudentPointLedger_clientId_createdAt_idx" ON "StudentPointLedger"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentPointLedger_createdAt_idx" ON "StudentPointLedger"("createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_creditClientId_fkey" FOREIGN KEY ("creditClientId") REFERENCES "CreditClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPointLedger" ADD CONSTRAINT "StudentPointLedger_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
