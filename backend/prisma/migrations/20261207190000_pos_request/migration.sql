-- CreateTable
CREATE TABLE "PosRequest" (
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosRequest_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "PosRequest_createdAt_idx" ON "PosRequest"("createdAt");

