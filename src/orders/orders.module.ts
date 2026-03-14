import { Module } from "@nestjs/common";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";
import { OrderPdfService } from "./order-pdf.service";
import { PrismaModule } from "../prisma/prisma.module";
import { DashboardModule } from "../dashboard/dashboard.module";

@Module({
  imports: [PrismaModule, DashboardModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrderPdfService],
})
export class OrdersModule {}
