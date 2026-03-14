import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { Inject } from "@nestjs/common";
import type { Cache } from "cache-manager";
@Injectable()
export class DashboardService {
constructor(
  private prisma: PrismaService,
  @Inject(CACHE_MANAGER) private readonly cache: Cache
) {}

  // ================================
  // DATE RANGE HELPER
  // ================================
  private getDateRange(range: string) {
    const now = new Date();
    let startDate = new Date();

    if (range === "7d") {
      startDate.setDate(now.getDate() - 7);
    } else if (range === "30d") {
      startDate.setDate(now.getDate() - 30);
    } else if (range === "90d") {
      startDate.setDate(now.getDate() - 90);
    }

    return { startDate };
  }

  // ================================
  // PERCENT CHANGE HELPER
  // ================================
  private percentChange(previous: number, current: number) {
    if (previous === 0) return current > 0 ? 100 : 0;

    return Number(
      (((current - previous) / previous) * 100).toFixed(1)
    );
  }

  // ================================
  // TREND CALCULATION
  // ================================
  private async calculateTrend(
    tenantId: string,
    range: string,
    type: "revenue" | "orders" | "quotes"
  ) {
    const { startDate } = this.getDateRange(range);

    const previousStart = new Date(startDate);
    previousStart.setDate(startDate.getDate() - 7);

    if (type === "revenue") {
      const current = await this.prisma.order.aggregate({
        where: {
          tenantId,
          paymentStatus: "PAID",
          createdAt: { gte: startDate },
        },
        _sum: { total: true },
      });

      const previous = await this.prisma.order.aggregate({
        where: {
          tenantId,
          paymentStatus: "PAID",
          createdAt: {
            gte: previousStart,
            lt: startDate,
          },
        },
        _sum: { total: true },
      });

      return this.percentChange(
        previous._sum.total ?? 0,
        current._sum.total ?? 0
      );
    }

    if (type === "orders") {
      const current = await this.prisma.order.count({
        where: {
          tenantId,
          createdAt: { gte: startDate },
        },
      });

      const previous = await this.prisma.order.count({
        where: {
          tenantId,
          createdAt: {
            gte: previousStart,
            lt: startDate,
          },
        },
      });

      return this.percentChange(previous, current);
    }

    if (type === "quotes") {
      const current = await this.prisma.quote.count({
        where: {
          tenantId,
          createdAt: { gte: startDate },
        },
      });

      const previous = await this.prisma.quote.count({
        where: {
          tenantId,
          createdAt: {
            gte: previousStart,
            lt: startDate,
          },
        },
      });

      return this.percentChange(previous, current);
    }

    return 0;
  }

  // ================================
  // OVERVIEW
  // ================================
 async getOverview(tenantId: string, range: string = "7d") {
  const cacheKey = `dashboard:overview:${tenantId}:${range}`;

  const cached = await this.cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const { startDate } = this.getDateRange(range);

  const totalQuotes = await this.prisma.quote.count({
    where: { tenantId, createdAt: { gte: startDate } },
  });

  const totalOrders = await this.prisma.order.count({
    where: { tenantId, createdAt: { gte: startDate } },
  });

  const revenue = await this.prisma.order.aggregate({
    where: {
      tenantId,
      paymentStatus: "PAID",
      createdAt: { gte: startDate },
    },
    _sum: { total: true },
  });

  const pendingProduction = await this.prisma.order.count({
    where: {
      tenantId,
      status: "IN_PRODUCTION",
    },
  });

  const result = {
    totalQuotes,
    totalOrders,
    totalRevenue: revenue._sum.total ?? 0,
    pendingProduction,
  };

  await this.cache.set(cacheKey, result, 60); // cache 60 seconds

  return result;
}

  // ================================
  // REVENUE TREND
  // ================================
async getRevenueTrend(tenantId: string, range: string) {
  const { startDate } = this.getDateRange(range);

  const rows = await this.prisma.dashboardDailyStat.findMany({
    where: {
      tenantId,
      day: { gte: startDate },
    },
    orderBy: { day: "asc" },
    select: {
      day: true,
      paidRevenue: true,
      orders: true,
    },
  });

  return rows.map((r) => ({
    label: r.day.toISOString().slice(0, 10),
    revenue: r.paidRevenue,
    orders: r.orders,
  }));
}

  // ================================
  // RECENT ORDERS
  // ================================
  async getRecentOrders(tenantId: string, limit: number) {
    return this.prisma.order.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        customerName: true,
        total: true,
        status: true,
      },
    });
  }
}