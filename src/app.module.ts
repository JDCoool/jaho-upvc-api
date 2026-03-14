import { Module } from "@nestjs/common";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { QuotesModule } from "./quotes/quotes.module";
import { PricingModule } from "./pricing/pricing.module";
import { PdfModule }   from "./pdf/pdf.module"
import { OrdersModule } from "./orders/orders.module"
import { MaterialsModule } from "./materials/materials.module";
import { AuditModule } from "./audit/audit.module"
import { DashboardModule } from "./dashboard/dashboard.module";
import { CacheModule } from "@nestjs/cache-manager";
import * as redisStore from "cache-manager-redis-store";
import { ScheduleModule } from "@nestjs/schedule";

@Module({
  imports: [PrismaModule, AuthModule, QuotesModule,PricingModule, PdfModule, OrdersModule, MaterialsModule, AuditModule, DashboardModule,  CacheModule.register({
      isGlobal: true,
    store: redisStore,
      host: "localhost",
      port: 6379,
      ttl: 60, // 60 seconds cache
    }),ScheduleModule.forRoot()],
})
export class AppModule {}
