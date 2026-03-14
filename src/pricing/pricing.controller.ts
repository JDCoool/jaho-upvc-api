import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { JwtGuard } from "../auth/jwt.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { Role } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PricingService } from "./pricing.service";

@Controller("pricing")
@UseGuards(JwtGuard, RolesGuard)
export class PricingController {
  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService   // ✅ INJECT HERE
  ) {}

  // ✅ Anyone logged in can VIEW pricing
 @Get()
async get(@Req() req: any) {
  const tenantId = req.user.tenantId;

  let config = await this.prisma.pricingConfig.findUnique({
    where: { tenantId },
  });

  // 👇 AUTO-CREATE DEFAULT PRICING
  if (!config) {
    config = await this.prisma.pricingConfig.create({
      data: {
        tenantId,

        slidingRate: 650,
        casementRate: 700,
        fixedRate: 500,
        doorRate: 800,

        glassSingle: 120,
        glassDouble: 220,
        glassToughened: 300,

        meshRate: 80,

        hardwareSliding: 1200,
        hardwareCasement: 1500,
        hardwareDoor: 2500,

        taxPercent: 18,
      },
    });
  }

  return config;
}


  // 🔒 ONLY COMPANY_ADMIN can UPDATE pricing
@Put()
updatePricing(
  @Req() req,
  @Body() dto
) {
 console.log("FULL USER OBJECT:", req.user.sub);

  return this.pricingService.updatePricing(
    req.user.tenantId,
    dto,
    req.user.userId
  );
}


@Get("history")
async getPricingHistory(@Req() req) {
  const history = await this.prisma.pricingHistory.findMany({
    where: { tenantId: req.user.tenantId },
    orderBy: { changedAt: "desc" },
  });

  // fetch users in one go (efficient)
  const userIds = [...new Set(history.map(h => h.changedBy))];

  const users = await this.prisma.user.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  const userMap = Object.fromEntries(
    users.map(u => [u.id, u])
  );

  return history.map(h => ({
    ...h,
    changedByUser: userMap[h.changedBy] ?? null,
  }));
}


@Put("rollback/:historyId")
@Roles(Role.ADMIN)
rollbackPricing(
  @Req() req: any,
  @Param("historyId") historyId: string
) {
  return this.pricingService.rollbackPricing(
    req.user.tenantId,
    historyId,
    req.user.sub
  );
}




}
