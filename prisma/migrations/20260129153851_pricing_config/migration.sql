-- CreateTable
CREATE TABLE "PricingConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "slidingRate" INTEGER NOT NULL,
    "casementRate" INTEGER NOT NULL,
    "fixedRate" INTEGER NOT NULL,
    "doorRate" INTEGER NOT NULL,
    "glassSingle" INTEGER NOT NULL,
    "glassDouble" INTEGER NOT NULL,
    "glassToughened" INTEGER NOT NULL,
    "meshRate" INTEGER NOT NULL,
    "hardwareSliding" INTEGER NOT NULL,
    "hardwareCasement" INTEGER NOT NULL,
    "hardwareDoor" INTEGER NOT NULL,
    "taxPercent" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PricingConfig_tenantId_key" ON "PricingConfig"("tenantId");

-- AddForeignKey
ALTER TABLE "PricingConfig" ADD CONSTRAINT "PricingConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
