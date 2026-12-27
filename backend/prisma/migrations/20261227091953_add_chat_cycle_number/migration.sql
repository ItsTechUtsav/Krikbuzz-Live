-- DropIndex
DROP INDEX "ChatMessage_matchId_createdAt_idx";

-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "cycleNumber" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "ChatMessage_matchId_cycleNumber_createdAt_idx" ON "ChatMessage"("matchId", "cycleNumber", "createdAt");
