-- Referral (parrainage): a student shares a link; when the new customer it brought in earns their
-- first point, the inviter gets 5 points (ledger reason REFERRAL, once per invited customer).

-- AlterEnum
ALTER TYPE "EStudentPointReason" ADD VALUE 'REFERRAL';

-- AlterTable
ALTER TABLE "CreditClient" ADD COLUMN     "referralCode" TEXT,
ADD COLUMN     "referralRewardedAt" TIMESTAMP(3),
ADD COLUMN     "referredAt" TIMESTAMP(3),
ADD COLUMN     "referredById" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CreditClient_referralCode_key" ON "CreditClient"("referralCode");

-- CreateIndex
CREATE INDEX "CreditClient_referredById_idx" ON "CreditClient"("referredById");

-- AddForeignKey
ALTER TABLE "CreditClient" ADD CONSTRAINT "CreditClient_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "CreditClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
