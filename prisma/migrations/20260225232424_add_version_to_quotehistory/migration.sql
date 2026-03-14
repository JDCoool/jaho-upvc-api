-- AlterTable
ALTER TABLE "QuoteHistory" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "QuoteHistory_quoteId_idx" ON "QuoteHistory"("quoteId");

-- CreateIndex
CREATE INDEX "QuoteHistory_tenantId_idx" ON "QuoteHistory"("tenantId");
