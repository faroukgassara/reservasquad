-- Products sold at the till only. Additive: every existing product stays visible to clients.
ALTER TABLE "PosProduct" ADD COLUMN "visibleToClients" BOOLEAN NOT NULL DEFAULT true;
