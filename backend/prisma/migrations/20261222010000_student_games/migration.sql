-- Ranked games of the student space. Only adds: no existing table changes.
CREATE TYPE "EStudentGame" AS ENUM ('BOOK_TOWER', 'GRAND_ORAL', 'DOCTORATE');

CREATE TABLE "StudentGameRun" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "game" "EStudentGame" NOT NULL,
    "seed" INTEGER NOT NULL,
    "state" JSONB,
    "score" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 0,
    "scoredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentGameRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudentGameRun_game_scoredAt_idx" ON "StudentGameRun"("game", "scoredAt");

CREATE INDEX "StudentGameRun_clientId_game_createdAt_idx" ON "StudentGameRun"("clientId", "game", "createdAt");

ALTER TABLE "StudentGameRun" ADD CONSTRAINT "StudentGameRun_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CreditClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
