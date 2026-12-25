/*
  Warnings:

  - A unique constraint covering the columns `[matchId,cycleNumber,inningsNumber]` on the table `Innings` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "Innings_matchId_inningsNumber_key";

-- AlterTable
ALTER TABLE "Innings" ADD COLUMN     "cycleNumber" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "cycleNumber" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "Innings_matchId_cycleNumber_inningsNumber_key" ON "Innings"("matchId", "cycleNumber", "inningsNumber");
