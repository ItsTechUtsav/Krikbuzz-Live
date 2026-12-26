-- CreateTable
CREATE TABLE "InningsSummary" (
    "id" UUID NOT NULL,
    "inningsId" UUID NOT NULL,
    "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "CommentaryStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "InningsSummary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InningsSummary_inningsId_key" ON "InningsSummary"("inningsId");

-- CreateIndex
CREATE INDEX "InningsSummary_status_idx" ON "InningsSummary"("status");

-- AddForeignKey
ALTER TABLE "InningsSummary" ADD CONSTRAINT "InningsSummary_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "Innings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
