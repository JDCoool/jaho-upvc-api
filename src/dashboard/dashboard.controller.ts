import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { DashboardService } from "./dashboard.service";
import { JwtGuard } from "../auth/jwt.guard";

@Controller("dashboard")
@UseGuards(JwtGuard)
export class DashboardController {
  constructor(private dashboard: DashboardService) {}

  @Get("overview")
  async overview(@Req() req, @Query("range") range: string) {
    return this.dashboard.getOverview(req.user.tenantId, range);
  }

  // ✅ NEW: Revenue Trend
  @Get("revenue-trend")
  async revenueTrend(@Req() req, @Query("range") range: string) {
    return this.dashboard.getRevenueTrend(req.user.tenantId, range);
  }

  // ✅ NEW: Recent Orders
  @Get("recent-orders")
  async recentOrders(
    @Req() req,
    @Query("limit") limit: string
  ) {
    return this.dashboard.getRecentOrders(
      req.user.tenantId,
      Number(limit) || 5
    );
  }
}