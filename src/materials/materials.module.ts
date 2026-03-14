import { Module } from "@nestjs/common";
import { MaterialsService } from "./materials.service";
import { MaterialsController } from "./materials.controller";
import { PrismaService } from "../prisma/prisma.service";
import { AuditModule } from "../audit/audit.module";

@Module({
  imports: [AuditModule], // 👈 THIS FIXES YOUR ERROR
  providers: [MaterialsService, PrismaService],
  controllers: [MaterialsController],
})
export class MaterialsModule {}
