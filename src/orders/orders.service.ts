import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { PaymentMethod } from "@prisma/client";
import { DashboardCacheService } from "../dashboard/dashboard-cache.service";
@Injectable()
export class OrdersService {
  findByQuote(tenantId: string, quoteId: string) {
    throw new Error("Method not implemented.");
  }
 constructor(
  private prisma: PrismaService,
  private dashboardCache: DashboardCacheService
) {}
  async listOrders(tenantId: string) {
    return this.prisma.order.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
    });
  }

 async convertFromQuote(tenantId: string, quoteId: string) {
  const quote = await this.prisma.quote.findFirst({
    where: { id: quoteId, tenantId },
  });

  if (!quote) {
    throw new NotFoundException("Quote not found");
  }

  await this.prisma.quote.update({
    where: { id: quoteId },
    data: { isLocked: true },
  });

  const order = await this.prisma.order.create({
    data: {
      tenantId,
      quoteId: quote.id,
      customerName: quote.customerName,
      items: JSON.parse(JSON.stringify(quote.items)),
      total: quote.total,
      advancePaid: 0,
      balanceAmount: quote.total,
      paymentStatus: "PENDING",
      status: OrderStatus.NEW,
    },
  });

  // ✅ invalidate dashboard cache
  await this.dashboardCache.invalidateTenant(tenantId);

  return order;
}

 async updateStatus(
  tenantId: string,
  orderId: string,
  status: OrderStatus
) {
 const order = await this.prisma.order.update({
  where: {
    id: orderId,
    tenantId,
  },
  data: { status },
});

  await this.dashboardCache.invalidateTenant(tenantId);

  return order;
}

    async getOrder(tenantId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: { tenant: true },
    });

    if (!order) throw new NotFoundException("Order not found");
    return order;
  }




async addPayment(
  tenantId: string,
  orderId: string,
  amount: number,
  method: PaymentMethod,
  note?: string
) {
  const order = await this.prisma.order.findFirst({
    where: { id: orderId, tenantId },
  });

  if (!order) throw new Error("Order not found");

  const newAdvance = order.advancePaid + amount;
  const balance = order.total - newAdvance;

  const paymentStatus =
    balance <= 0 ? "PAID" : newAdvance > 0 ? "PARTIAL" : "PENDING";

  await this.prisma.payment.create({
    data: {
      tenantId,
      orderId,
      amount,
      method,
      note,
    },
  });

await this.prisma.order.update({
  where: { id: orderId },
  data: {
    advancePaid: newAdvance,
    balanceAmount: Math.max(balance, 0),
    paymentStatus,
  },
});

await this.dashboardCache.invalidateTenant(tenantId);

return this.prisma.order.findFirst({
  where: { id: orderId, tenantId },
});;
}


async getPayments(tenantId: string, orderId: string) {
  return this.prisma.payment.findMany({
    where: {
      tenantId,
      orderId,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}


async findByQuotes(tenantId: string, quoteId: string) {
  return this.prisma.order.findFirst({
    where: { tenantId, quoteId },
    select: { id: true, status: true },
  });
}


}
