-- Multiple barcodes per POS product (primary still on PosProduct.barcode).
CREATE TABLE "PosProductBarcode" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosProductBarcode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PosProductBarcode_code_key" ON "PosProductBarcode"("code");
CREATE INDEX "PosProductBarcode_productId_idx" ON "PosProductBarcode"("productId");

ALTER TABLE "PosProductBarcode" ADD CONSTRAINT "PosProductBarcode_productId_fkey" FOREIGN KEY ("productId") REFERENCES "PosProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing primary barcodes.
INSERT INTO "PosProductBarcode" ("id", "productId", "code", "createdAt")
SELECT gen_random_uuid()::text, p."id", TRIM(p."barcode"), NOW()
FROM "PosProduct" p
WHERE p."barcode" IS NOT NULL
  AND TRIM(p."barcode") <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "PosProductBarcode" b WHERE b."code" = TRIM(p."barcode")
  );
