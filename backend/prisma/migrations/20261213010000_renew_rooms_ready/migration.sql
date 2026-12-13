-- Pass renewal reminders, snack-bar order ready, room booking by students. Additions only.
ALTER TYPE "ENotificationType" ADD VALUE IF NOT EXISTS 'STUDENT_ROOM_BOOKED';
ALTER TYPE "ENotificationType" ADD VALUE IF NOT EXISTS 'STUDENT_PASS_ENDING';
ALTER TYPE "ENotificationType" ADD VALUE IF NOT EXISTS 'STUDENT_ORDER_READY';
ALTER TYPE "ENotificationType" ADD VALUE IF NOT EXISTS 'STUDENT_ROOM_CHANGED';

ALTER TABLE "Subscription" ADD COLUMN "endingSoonNotifiedAt" TIMESTAMP(3),
ADD COLUMN "lastDayNotifiedAt" TIMESTAMP(3);

ALTER TABLE "SaleOrder" ADD COLUMN "readyAt" TIMESTAMP(3);

ALTER TABLE "Room" ADD COLUMN "studentBookable" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Reservation" ADD COLUMN "clientId" TEXT,
ADD COLUMN "saleOrderId" TEXT;

CREATE UNIQUE INDEX "Reservation_saleOrderId_key" ON "Reservation"("saleOrderId");
CREATE INDEX "Reservation_clientId_idx" ON "Reservation"("clientId");

ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_saleOrderId_fkey" FOREIGN KEY ("saleOrderId") REFERENCES "SaleOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
