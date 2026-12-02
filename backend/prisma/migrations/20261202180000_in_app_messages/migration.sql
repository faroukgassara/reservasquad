-- CreateTable
CREATE TABLE "InAppMessage" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" "EAnnouncementAudience" NOT NULL,
    "targetClientIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "withdrawnAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InAppMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InAppMessage_startsAt_idx" ON "InAppMessage"("startsAt");

-- CreateIndex
CREATE INDEX "InAppMessage_endsAt_idx" ON "InAppMessage"("endsAt");

-- AddForeignKey
ALTER TABLE "InAppMessage" ADD CONSTRAINT "InAppMessage_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

