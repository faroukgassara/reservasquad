-- At closing the cashier now counts both the takings set aside and the float left behind.
-- "countedCash" holds the two added up; this holds the takings part. Older sessions stay empty.
ALTER TABLE "PosSession" ADD COLUMN "removedCash" DECIMAL(12,3);
