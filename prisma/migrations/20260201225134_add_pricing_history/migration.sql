-- CreateTable
CREATE TABLE "PricingHistory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pricingConfigId" TEXT NOT NULL,
    "changedBy" TEXT NOT NULL,
    "oldValues" JSONB NOT NULL,
    "newValues" JSONB NOT NULL,
    "reason" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PricingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PricingHistory_tenantId_idx" ON "PricingHistory"("tenantId");

-- CreateIndex
CREATE INDEX "PricingHistory_pricingConfigId_idx" ON "PricingHistory"("pricingConfigId");

-- AddForeignKey
ALTER TABLE "PricingHistory" ADD CONSTRAINT "PricingHistory_pricingConfigId_fkey" FOREIGN KEY ("pricingConfigId") REFERENCES "PricingConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
