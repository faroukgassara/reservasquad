-- Reports point to a fixed list of places (Salle 1–3, Bibliothèque, Buvette, Open space) instead of
-- the bookable rooms, which only cover Salle 1 and Salle 3. No report had a room yet.

-- CreateEnum
CREATE TYPE "EFeedbackLocation" AS ENUM ('SALLE_1', 'SALLE_2', 'SALLE_3', 'BIBLIOTHEQUE', 'BUVETTE', 'OPEN_SPACE');

-- DropForeignKey
ALTER TABLE "Feedback" DROP CONSTRAINT "Feedback_roomId_fkey";

-- AlterTable
ALTER TABLE "Feedback" DROP COLUMN "roomId",
ADD COLUMN     "location" "EFeedbackLocation";
