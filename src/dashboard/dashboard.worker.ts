import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardWorker {
  private logger = new Logger(DashboardWorker.name);

  constructor(private prisma: PrismaService) {}

  // Runs every 15 minutes (enterprise-friendly)
  @Cron("*/15 * * * *")
  async refreshDailyStats() {
    this.logger.log("Refreshing dashboard analytics...");

    const tenants = await this.prisma.tenant.findMany({
      select: { id: true },
    });

    for (const t of tenants) {
      await this.buildTenantDailyStats(t.id);
    }

    this.logger.log("Dashboard analytics refresh complete ✅");
  }

  private async buildTenantDailyStats(tenantId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Example: rebuild last 30 days (adjust later)
    const start = new Date(today);
    start.setDate(today.getDate() - 30);

    // Pull orders once
    const orders = await this.prisma.order.findMany({
      where: {
        tenantId,
        createdAt: { gte: start },
      },
      select: {
        total: true,
        paymentStatus: true,
        status: true,
        createdAt: true,
      },
    });

    // Pull quotes once
    const quotes = await this.prisma.quote.findMany({
      where: {
        tenantId,
        createdAt: { gte: start },
      },
      select: { createdAt: true },
    });

    // group per day
    const map = new Map<string, any>();

    const dayKey = (d: Date) => {
      const dd = new Date(d);
      dd.setHours(0, 0, 0, 0);
      return dd.toISOString();
    };

    for (const o of orders) {
      const key = dayKey(o.createdAt);
      if (!map.has(key)) {
        map.set(key, {
          day: new Date(key),
          revenue: 0,
          paidRevenue: 0,
          orders: 0,
          pendingProduction: 0,
          quotes: 0,
        });
      }
      const row = map.get(key);
      row.revenue += o.total ?? 0;
      row.orders += 1;
      if (o.paymentStatus === "PAID") row.paidRevenue += o.total ?? 0;
      if (o.status === "IN_PRODUCTION") row.pendingProduction += 1;
    }

    for (const q of quotes) {
      const key = dayKey(q.createdAt);
      if (!map.has(key)) {
        map.set(key, {
          day: new Date(key),
          revenue: 0,
          paidRevenue: 0,
          orders: 0,
          pendingProduction: 0,
          quotes: 0,
        });
      }
      map.get(key).quotes += 1;
    }

    // upsert results
    for (const [, row] of map.entries()) {
      await this.prisma.dashboardDailyStat.upsert({
        where: {
          tenantId_day: {
            tenantId,
            day: row.day,
          },
        },
        create: {
          tenantId,
          day: row.day,
          revenue: row.revenue,
          paidRevenue: row.paidRevenue,
          orders: row.orders,
          quotes: row.quotes,
          pendingProduction: row.pendingProduction,
        },
        update: {
          revenue: row.revenue,
          paidRevenue: row.paidRevenue,
          orders: row.orders,
          quotes: row.quotes,
          pendingProduction: row.pendingProduction,
        },
      });
    }
  }
}