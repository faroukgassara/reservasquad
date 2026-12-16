-- Who was asked for a Google review, and who opened Google. Additions only; no existing table changes.

-- CreateTable
CREATE TABLE "GoogleReviewAsk" (
    "clientId" TEXT NOT NULL,
    "askCount" INTEGER NOT NULL DEFAULT 0,
    "firstAskedAt" TIMESTAMP(3),
    "lastAskedAt" TIMESTAMP(3),
    "dismissedAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),

    CONSTRAINT "GoogleReviewAsk_pkey" PRIMARY KEY ("clientId")
);

-- AddForeignKey
ALTER TABLE "GoogleReviewAsk" ADD CONSTRAINT "GoogleReviewAsk_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
