-- The dinar has three decimals and the till works in millimes; these columns kept two,
-- so a 4.124 DT remainder was stored as 4.12. Widening keeps every existing value as it is.

ALTER TABLE "Professor"
  ALTER COLUMN "specialPrice" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "Room"
  ALTER COLUMN "pricePerHour" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "Reservation"
  ALTER COLUMN "price" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "DailyIncome"
  ALTER COLUMN "totalIncome" SET DATA TYPE DECIMAL(12, 3),
  ALTER COLUMN "savings" SET DATA TYPE DECIMAL(12, 3),
  ALTER COLUMN "benefits" SET DATA TYPE DECIMAL(12, 3),
  ALTER COLUMN "savingsForCharges" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "MonthlyCarryover"
  ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "IncomeLine"
  ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "Credit"
  ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12, 3);

ALTER TABLE "CreditPayment"
  ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12, 3);
