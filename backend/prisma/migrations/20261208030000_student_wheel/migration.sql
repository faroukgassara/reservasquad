-- Spin wheel of the student space.
ALTER TYPE "EStudentPointReason" ADD VALUE 'WHEEL_SPIN';
ALTER TYPE "EStudentPointReason" ADD VALUE 'WHEEL_PRIZE';

CREATE TABLE "WheelSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "freeSpins" INTEGER NOT NULL DEFAULT 3,
    "spinCost" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "slices" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,

    CONSTRAINT "WheelSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentWheelSpin" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "windowStartedAt" TIMESTAMP(3),
    "cost" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "sliceKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "prizeKind" TEXT NOT NULL,
    "points" DECIMAL(12,3),
    "productId" TEXT,
    "refType" TEXT,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentWheelSpin_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudentWheelSpin_clientId_createdAt_idx" ON "StudentWheelSpin"("clientId", "createdAt");

ALTER TABLE "StudentWheelSpin" ADD CONSTRAINT "StudentWheelSpin_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
