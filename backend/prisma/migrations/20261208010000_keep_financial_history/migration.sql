-- Permanently deleting a client or a product took their debts, payments, points and purchase
-- entries with it. The database now refuses instead.
ALTER TABLE "Credit" DROP CONSTRAINT "Credit_clientId_fkey";
ALTER TABLE "Credit" ADD CONSTRAINT "Credit_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CreditPayment" DROP CONSTRAINT "CreditPayment_creditId_fkey";
ALTER TABLE "CreditPayment" ADD CONSTRAINT "CreditPayment_creditId_fkey"
  FOREIGN KEY ("creditId") REFERENCES "Credit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StudentPointLedger" DROP CONSTRAINT "StudentPointLedger_clientId_fkey";
ALTER TABLE "StudentPointLedger" ADD CONSTRAINT "StudentPointLedger_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PosStockEntry" DROP CONSTRAINT "PosStockEntry_productId_fkey";
ALTER TABLE "PosStockEntry" ADD CONSTRAINT "PosStockEntry_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "PosProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
