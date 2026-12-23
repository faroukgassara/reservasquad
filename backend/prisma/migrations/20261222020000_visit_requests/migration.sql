-- Requests from the public page, and how customers heard about us. Only adds: no existing table changes.
CREATE TYPE "EVisitRequestKind" AS ENUM ('VISIT', 'ROOM');

CREATE TYPE "EVisitRequestStatus" AS ENUM ('NEW', 'CONTACTED', 'CAME', 'LOST');

CREATE TABLE "VisitRequest" (
    "id" TEXT NOT NULL,
    "kind" "EVisitRequestKind" NOT NULL DEFAULT 'VISIT',
    "status" "EVisitRequestStatus" NOT NULL DEFAULT 'NEW',
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "profile" TEXT,
    "wantedOn" DATE,
    "moment" TEXT,
    "people" INTEGER,
    "message" TEXT,
    "source" TEXT,
    "campaign" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'fr',
    "clientId" TEXT,
    "handledById" TEXT,
    "contactedAt" TIMESTAMP(3),
    "cameAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisitRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientSource" (
    "clientId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "campaign" TEXT,
    "via" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientSource_pkey" PRIMARY KEY ("clientId")
);

CREATE INDEX "VisitRequest_status_createdAt_idx" ON "VisitRequest"("status", "createdAt");

CREATE INDEX "VisitRequest_phone_idx" ON "VisitRequest"("phone");

CREATE INDEX "VisitRequest_clientId_idx" ON "VisitRequest"("clientId");

CREATE INDEX "ClientSource_source_idx" ON "ClientSource"("source");

ALTER TABLE "VisitRequest" ADD CONSTRAINT "VisitRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VisitRequest" ADD CONSTRAINT "VisitRequest_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClientSource" ADD CONSTRAINT "ClientSource_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
