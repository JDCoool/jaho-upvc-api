-- CreateTable
CREATE TABLE "DashboardDailyStat" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "revenue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "paidRevenue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "quotes" INTEGER NOT NULL DEFAULT 0,
    "pendingProduction" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DashboardDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DashboardDailyStat_tenantId_day_idx" ON "DashboardDailyStat"("tenantId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "DashboardDailyStat_tenantId_day_key" ON "DashboardDailyStat"("tenantId", "day");
