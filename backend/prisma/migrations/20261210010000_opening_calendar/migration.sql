-- Opening calendar: reusable colored schedules painted on dates.
-- Replaces the first opening-hours design (normal week + seasons + closures), which held test data only.
DROP TABLE IF EXISTS "OpeningClosure";
DROP TABLE IF EXISTS "OpeningSchedule";

CREATE TABLE "OpeningSchedule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "week" JSONB NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpeningSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OpeningDay" (
    "date" DATE NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpeningDay_pkey" PRIMARY KEY ("date")
);

CREATE INDEX "OpeningDay_scheduleId_idx" ON "OpeningDay"("scheduleId");

ALTER TABLE "OpeningDay" ADD CONSTRAINT "OpeningDay_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "OpeningSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
