import { Module } from "@nestjs/common";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";
import { PrismaService } from "../prisma/prisma.service";
import { DashboardWorker } from "./dashboard.worker";
import { DashboardCacheService }  from "./dashboard-cache.service"
import { CacheModule } from "@nestjs/cache-manager";

@Module({
     imports: [CacheModule.register()],
  controllers: [DashboardController],
  providers: [DashboardService, PrismaService, DashboardWorker, DashboardCacheService],
  exports: [DashboardCacheService],
})
export class DashboardModule {}