import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

import { PricingEngine } from "./engine/pricing-engine";
function extractPricingFields(values: any) {
  return {
    slidingRate: values.slidingRate,
    casementRate: values.casementRate,
    fixedRate: values.fixedRate,
    doorRate: values.doorRate,
    glassSingle: values.glassSingle,
    glassDouble: values.glassDouble,
    glassToughened: values.glassToughened,
    meshRate: values.meshRate,
    hardwareSliding: values.hardwareSliding,
    hardwareCasement: values.hardwareCasement,
    hardwareDoor: values.hardwareDoor,
    taxPercent: values.taxPercent,
  };
}




@Injectable()
export class PricingService {
  constructor(private prisma: PrismaService) {}

  async updatePricing(
  tenantId: string,
  dto: any,
  userId: string
) {
  const current = await this.prisma.pricingConfig.findUnique({
    where: { tenantId },
  });

  if (!current) {
    throw new NotFoundException("Pricing not found");
  }

  // ✅ 1. Save history FIRST
  await this.prisma.pricingHistory.create({
    data: {
      tenantId,
      pricingConfigId: current.id,
      changedBy: userId,
      oldValues: current,
      newValues: dto,
      reason: dto.reason ?? null,
    },
  });

  // ✅ 2. Update current pricing
  return this.prisma.pricingConfig.update({
    where: { tenantId },
    data: {
      slidingRate: dto.slidingRate,
      casementRate: dto.casementRate,
      fixedRate: dto.fixedRate,
      doorRate: dto.doorRate,
      glassSingle: dto.glassSingle,
      glassDouble: dto.glassDouble,
      glassToughened: dto.glassToughened,
      meshRate: dto.meshRate,
      hardwareSliding: dto.hardwareSliding,
      hardwareCasement: dto.hardwareCasement,
      hardwareDoor: dto.hardwareDoor,
      taxPercent: dto.taxPercent,
       changedBy: userId,   // 🔥 ADD THIS
      reason: dto.reason ?? null,
    },
  });
}


async recalculateQuoteItems(
  tenantId: string,
  items: any
) {
  const config = await this.prisma.pricingConfig.findUnique({
    where: { tenantId },
  });

  if (!config) {
    throw new NotFoundException("Pricing not configured");
  }

  let subtotal = 0;

  const updatedLineItems = await Promise.all(
    items.lineItems.map(async (li: any) => {
      if (li.type !== "PRODUCT") return li;

      const breakdown = await this.calculate(tenantId, li.input);

      subtotal += breakdown.subtotal;

      return {
        ...li,
        breakdown,
      };
    })
  );

  // ===== APPLY DISCOUNT =====
  const discountAmount = PricingEngine.calculateDiscount(
    subtotal,
    items.summary.discountType,
    items.summary.discountValue
  );

  const discountedSubtotal = subtotal - discountAmount;
  const tax = (discountedSubtotal * config.taxPercent) / 100;
  const total = discountedSubtotal + tax;

  return {
    ...items,
    lineItems: updatedLineItems,
    summary: {
      ...items.summary,
      subtotal: discountedSubtotal,
      discountAmount,
      tax,
      total,
      taxPercent: config.taxPercent,
    },
  };
}

async calculate(
  tenantId: string,
  dto: any,
  opts?: { marginPercent?: number; currency?: "INR" | "CAD" | "USD" }
) {
  const config = await this.prisma.pricingConfig.findUnique({ where: { tenantId } });
  if (!config) throw new NotFoundException("Pricing not configured");

  const marginPercent =
    typeof opts?.marginPercent === "number" ? opts.marginPercent : Number(config.defaultMargin ?? 0);

  return PricingEngine.calculateProduct(
    {
      config,
      currency: opts?.currency ?? "INR",
      marginPercent,
    },
    dto
  );
}

 // 🔁 ROLLBACK PRICING
  async rollbackPricing(
    tenantId: string,
    historyId: string,
    userId: string
  ) {
    const history = await this.prisma.pricingHistory.findUnique({
      where: { id: historyId },
    });

    if (!history || history.tenantId !== tenantId) {
      throw new BadRequestException("Invalid pricing history record");
    }

    // 🛑 SAFETY CHECK: quotes created after this change
    const quotesAfterChange = await this.prisma.quote.count({
      where: {
        tenantId,
        createdAt: {
          gt: history.changedAt,
        },
      },
    });

    if (quotesAfterChange > 0) {
      throw new BadRequestException(
        "Cannot rollback pricing. Quotes already created using current pricing."
      );
    }

    // 🔄 Restore pricing
    await this.prisma.pricingConfig.update({
      where: { tenantId },
      data: extractPricingFields(history.oldValues),

    });

    // 🧾 Log rollback as NEW history entry
    await this.prisma.pricingHistory.create({
  data: {
    tenantId,
    pricingConfigId: history.pricingConfigId,
    changedBy: userId,
    oldValues: history.newValues as any,
    newValues: history.oldValues as any,
    reason: "Rollback to previous pricing",
  },
});

    return { success: true };
  }

}
