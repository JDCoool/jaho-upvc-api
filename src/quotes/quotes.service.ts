import { Injectable } from "@nestjs/common";
import { Prisma, Quote } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PricingService } from "../pricing/pricing.service";
import { CreateQuoteDto } from "./dto/create-quote.dto";

import { NotFoundException } from "@nestjs/common";






type WindowInput = {
  width: number;
  height: number;
  windowType: string;
  glassType: string;
  mesh: boolean;
};

type WindowBreakdown = {
  area: number;
  profileCost: number;
  glassCost: number;
  meshCost: number;
  hardwareCost: number;
  subtotal: number;
  discountType: "AMOUNT" | "PERCENT";
  discountValue: number;
  discountAmount: number;
  discountedSubtotal: number;
  tax: number;
  taxPercent: number;
  total: number;
};

type WindowItem = {
  input: WindowInput;
  breakdown: WindowBreakdown;
};



// ====== V2 Types (pure) ======
type QuoteItemsV2 = {
  version: 2;
  lineItems: any[]; // you can type strongly later
  summary: {
    subtotal: number;
    tax: number;
    taxPercent: number;
    total: number;
    discountType: "AMOUNT" | "PERCENT";
    discountValue: number;
    discountAmount: number;
  };
};






// safe object helper
function asObject(v: unknown): Record<string, any> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as any) : {};
}

/**
 * ✅ PURE v2 loader
 * - If v2 exists => return as is
 * - If legacy windows exist => convert ONCE into v2 lineItems
 *   (No more `windows` stored in v2)
 */
function getQuoteItemsV2(quote: Quote): QuoteItemsV2 {
  const items = asObject(quote.items);

  if ((items.version === 2 || items.version === 3) && Array.isArray(items.lineItems)) {
  return items as QuoteItemsV2;
}

  // legacy conversion
  const legacyWindows = Array.isArray(items.windows) ? items.windows : [];
  const summary = asObject(items.summary);

  return {
    version: 2,
  lineItems: legacyWindows.map((w: any) => ({
  type: "PRODUCT",
  category: "PRODUCT",
  name: "PRODUCT",
  input: w.input,
  breakdown: w.breakdown,
})),
    summary: {
      subtotal: Number(summary.subtotal ?? 0),
      tax: Number(summary.tax ?? 0),
      taxPercent: Number(summary.taxPercent ?? 0),
      total: Number(summary.total ?? 0),
      discountType: (summary.discountType ?? "AMOUNT") as "AMOUNT" | "PERCENT",
      discountValue: Number(summary.discountValue ?? 0),
      discountAmount: Number(summary.discountAmount ?? 0),
    },
  };
}

function calculateDiscount(
  base: number,
  type: "AMOUNT" | "PERCENT",
  value: number
): number {
  if (type === "PERCENT") return Math.round((base * value) / 100);
  return Math.min(value, base);
}

/**
 * ✅ recompute summary from lineItems only
 * WINDOW uses discountedSubtotal+tax
 * LABOUR/SERVICE/MATERIAL uses subtotal (tax=0 currently)
 */
function recomputeQuoteSummary(items: QuoteItemsV2): QuoteItemsV2 {
  let subtotal = 0;
  let tax = 0;

  for (const li of items.lineItems) {
    if (li.type === "PRODUCT") {
      subtotal += Number(li.breakdown.discountedSubtotal ?? 0);
      tax += Number(li.breakdown.tax ?? 0);
    } else {
      subtotal += Number(li.breakdown.subtotal ?? 0);
    }
  }

  const total = subtotal + tax;

  items.summary = {
    ...items.summary,
    subtotal: Math.round(subtotal),
    tax: Math.round(tax),
    total: Math.round(total),
  };

  return items;
}

/**
 * ✅ Get Nth WINDOW in lineItems
 */
function getNthProductLineItemIndex(items: QuoteItemsV2, windowIndex: number) {
  let count = -1;
  for (let i = 0; i < items.lineItems.length; i++) {
    if (items.lineItems[i].type === "PRODUCT") {
      count++;
      if (count === windowIndex) return i;
    }
  }
  return -1;
}


type ProfitReportRow = {
  quoteId: string;
  customerName: string;
  createdAt: Date;
  currency: string;

  revenue: number; // sell subtotal
  cost: number;    // cost subtotal
  profit: number;  // revenue - cost
  marginPercent: number; // profit / revenue * 100
};

function toNum(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}



@Injectable()
export class QuotesService {
  constructor(
    private prisma: PrismaService,
     private pricingService: PricingService,
  ) {}

  private async assertVersionMatch(
  tenantId: string,
  quoteId: string,
  expectedVersion: number
) {
  const quote = await this.prisma.quote.findFirst({
    where: { id: quoteId, tenantId },
    select: { version: true, isLocked: true },
  });

  if (!quote) throw new Error("Quote not found");

  if (quote.isLocked) {
    throw new Error("Quote is locked. Cannot modify.");
  }

  if (quote.version !== expectedVersion) {
    throw new Error("Quote modified by another user. Please refresh.");
  }
}


private detectQuoteChanges(oldQuote: any, newItems: any) {
  const changes: any[] = [];

  const oldWindows = oldQuote.items.lineItems.filter(
    (li: any) => li.type === "PRODUCT"
  );

  const newWindows = newItems.lineItems.filter(
    (li: any) => li.type === "PRODUCT"
  );

  newWindows.forEach((w: any, index: number) => {
    const oldInput = oldWindows[index]?.input ?? {};
    const newInput = w.input ?? {};

    for (const key of Object.keys(newInput)) {
      if (String(oldInput[key]) !== String(newInput[key])) {
        changes.push({
          type: "PRODUCT",
          index,
          field: key,
          before: oldInput[key],
          after: newInput[key],
        });
      }
    }
  });

  return changes;
}

async acquireLock(tenantId: string, quoteId: string, userId: string) {
  const quote = await this.prisma.quote.findFirst({
    where: { id: quoteId, tenantId },
  });

  if (!quote) throw new Error("Quote not found");
  if (quote.isLocked) throw new Error("Quote is ORDERED");

  const now = new Date();

  if (
    quote.lockedBy &&
    quote.lockedBy !== userId &&
    quote.lockExpiresAt &&
    quote.lockExpiresAt > now
  ) {
    throw new Error("Quote is currently being edited by another user.");
  }

  return this.prisma.quote.update({
    where: { id: quoteId },
    data: {
      lockedBy: userId,
      lockedAt: now,
      lockExpiresAt: new Date(now.getTime() + 2 * 60 * 1000), // 2 min TTL
    },
  });
}

async releaseLock(tenantId: string, quoteId: string, userId: string) {
  const quote = await this.prisma.quote.findFirst({
    where: { id: quoteId, tenantId },
  });

  if (!quote) return;

  if (quote.lockedBy === userId) {
    await this.prisma.quote.update({
      where: { id: quoteId },
      data: {
        lockedBy: null,
        lockedAt: null,
        lockExpiresAt: null,
      },
    });
  }
}

async createQuote(tenantId: string, dto: CreateQuoteDto) {
  if (!dto.items?.length) throw new Error("No items provided");

  const lineItems: any[] = [];

  let subtotal = 0;
  let tax = 0;
  let taxPercent = 0;

  for (const item of dto.items) {

    // ================= PRODUCT =================
    if (item.type === "PRODUCT") {

      const input = {
        width: Number(item.width),
        height: Number(item.height),
        windowType: item.windowType,
        glassType: item.glassType,
        mesh: Boolean(item.mesh),
      };

      const price = await this.pricingService.calculate(tenantId, input);
      taxPercent = price.taxPercent;

      const discountAmount =
        item.discountType && item.discountValue
          ? calculateDiscount(price.subtotal, item.discountType, item.discountValue)
          : 0;

      const discountedSubtotal = price.subtotal - discountAmount;
      const productTax = (discountedSubtotal * price.taxPercent) / 100;
      const total = discountedSubtotal + productTax;

      subtotal += discountedSubtotal;
      tax += productTax;

      lineItems.push({
        type: "PRODUCT",
        category: item.category ?? "PRODUCT",
        name: item.name ?? "Product",

        input,
        breakdown: {
          area: price.area,
          subtotal: price.subtotal,
          discountType: item.discountType ?? "AMOUNT",
          discountValue: item.discountValue ?? 0,
          discountAmount,
          discountedSubtotal,
          tax: productTax,
          taxPercent: price.taxPercent,
          total,
        },
      });
    }

    // ================= LABOUR / SERVICE =================
    if (item.type === "LABOUR" || item.type === "SERVICE") {

      const qty = Number(item.qty ?? 0);
      const rate = Number(item.rate ?? 0);
      const sub = qty * rate;

      subtotal += sub;

      lineItems.push({
        type: item.type,
        name: item.name,
        input: { qty, rate, unit: item.unit ?? "hours" },
        breakdown: {
          subtotal: sub,
          tax: 0,
          total: sub,
        },
      });
    }

    // ================= MATERIAL =================
    if (item.type === "MATERIAL") {

      const qty = Number(item.qty ?? 0);
      if (!item.materialId) throw new Error("materialId required");

      const material = await this.prisma.material.findFirst({
        where: { id: item.materialId, tenantId, isActive: true },
      });

      if (!material) throw new Error("Material not found");

      const sub = qty * Number(material.rate);

      subtotal += sub;

      lineItems.push({
        type: "MATERIAL",
        name: material.name,
        input: {
          materialId: material.id,
          qty,
          rate: material.rate,
          unit: material.unit,
        },
        breakdown: {
          subtotal: sub,
          tax: 0,
          total: sub,
        },
      });
    }
  }

  // ===== Quote-level Discount =====
  const quoteDiscountAmount =
    dto.discountType && dto.discountValue
      ? calculateDiscount(subtotal, dto.discountType, dto.discountValue)
      : 0;

  const discountedSubtotal = subtotal - quoteDiscountAmount;
  const finalTax = (discountedSubtotal * taxPercent) / 100;
  const finalTotal = discountedSubtotal + finalTax;

  const items = {
    version: 3, // 🔥 upgrade version
    lineItems,
    summary: {
      subtotal: Math.round(discountedSubtotal),
      tax: Math.round(finalTax),
      taxPercent,
      total: Math.round(finalTotal),
      discountType: dto.discountType ?? "AMOUNT",
      discountValue: dto.discountValue ?? 0,
      discountAmount: Math.round(quoteDiscountAmount),
    },
  };

  return this.prisma.quote.create({
    data: {
      tenantId,
      customerName: dto.customerName,
      items: items as Prisma.InputJsonValue,
      total: items.summary.total,
      version: 1,
    },
  });
}




  // 4️⃣ List quotes per tenant
 async listQuotes(
  tenantId: string,
  page = 1,
  limit = 10,
  search?: string,
  status?: "DRAFT" | "ORDERED",
  date?: string
) {
  const skip = (page - 1) * limit;

  const where: Prisma.QuoteWhereInput = {
    tenantId,
    isDeleted: false,
  };

  if (search) {
    where.customerName = {
      contains: search,
      mode: "insensitive",
    };
  }

  if (status === "ORDERED") {
    where.isLocked = true;
  }

  if (status === "DRAFT") {
    where.isLocked = false;
  }

  if (date) {
    const start = new Date(date);
    const end = new Date(date);
    end.setDate(end.getDate() + 1);

    where.createdAt = {
      gte: start,
      lt: end,
    };
  }

  const [items, total] = await Promise.all([
    this.prisma.quote.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    this.prisma.quote.count({ where }),
  ]);

  return {
    items,
    total,
    totalPages: Math.ceil(total / limit),
    page,
  };
}

async copyQuote(tenantId: string, id: string) {
  const quote = await this.prisma.quote.findFirst({ where: { id, tenantId } });
  if (!quote) throw new Error("Quote not found");

  const items = getQuoteItemsV2(quote);

  // reset quote-level discount
  items.summary.discountType = "AMOUNT";
  items.summary.discountValue = 0;
  items.summary.discountAmount = 0;

  // reset per-window discount (lineItems)
  for (const li of items.lineItems) {
    if (li.type !== "PRODUCT") continue;

    const baseSubtotal = Number(li.breakdown.subtotal ?? 0);
    li.breakdown.discountType = "AMOUNT";
    li.breakdown.discountValue = 0;
    li.breakdown.discountAmount = 0;
    li.breakdown.discountedSubtotal = baseSubtotal;

    const tax = (baseSubtotal * Number(li.breakdown.taxPercent ?? 0)) / 100;
    li.breakdown.tax = tax;
    li.breakdown.total = baseSubtotal + tax;
  }

  recomputeQuoteSummary(items);

  return this.prisma.quote.create({
    data: {
      tenantId,
      customerName: `${quote.customerName} (Copy)`,
      items: items as Prisma.InputJsonValue,
      total: items.summary.total,
    },
  });
}


async updateQuote(
  tenantId: string,
  userId: string,
  quoteId: string,
  expectedVersion: number,
  body: {
    customerName?: string;
    discountType?: "AMOUNT" | "PERCENT";
    discountValue?: number;
    windows?: {
      width: number;
      height: number;
      windowType: string;
      glassType: string;
      mesh: boolean;
    }[];
  }
) {
  return this.prisma.$transaction(async (tx) => {
    const quote = await tx.quote.findFirst({
      where: { id: quoteId, tenantId },
    });

    if (!quote) throw new Error("Quote not found");
    if (quote.isLocked) throw new Error("Quote is locked");

    if (quote.version !== expectedVersion) {
      throw new Error("Quote modified by another user. Please refresh.");
    }

    // 🔥 Deep clone old items
    const oldItems = JSON.parse(JSON.stringify(quote.items));
    let items = JSON.parse(JSON.stringify(quote.items));

    const changes: any[] = [];

    // =====================================================
    // 1️⃣ APPLY WINDOW UPDATES + DETECT CHANGES
    // =====================================================

    if (body.windows && Array.isArray(body.windows)) {
      const windows = body.windows;

      items.lineItems = items.lineItems.map((li: any, index: number) => {
        if (li.type !== "PRODUCT") return li;

        const newWindow = windows[index];
        if (!newWindow) return li;

        const oldInput = li.input;

        // 🔍 Detect per-field changes
        Object.keys(newWindow).forEach((key) => {
          if (String(oldInput[key]) !== String(newWindow[key])) {
            changes.push({
              type: "PRODUCT",
              index,
              field: key,
              before: oldInput[key],
              after: newWindow[key],
            });
          }
        });

        return {
          ...li,
          input: {
            width: newWindow.width,
            height: newWindow.height,
            windowType: newWindow.windowType,
            glassType: newWindow.glassType,
            mesh: newWindow.mesh,
          },
        };
      });
    }

    // =====================================================
    // 2️⃣ APPLY DISCOUNT UPDATE + DETECT CHANGE
    // =====================================================

    if (
      body.discountType &&
      typeof body.discountValue === "number"
    ) {
      if (
        body.discountType !== items.summary.discountType ||
        body.discountValue !== items.summary.discountValue
      ) {
        changes.push({
          type: "QUOTE",
          field: "discount",
          before: {
            type: items.summary.discountType,
            value: items.summary.discountValue,
          },
          after: {
            type: body.discountType,
            value: body.discountValue,
          },
        });
      }

      items.summary.discountType = body.discountType;
      items.summary.discountValue = body.discountValue;
    }

    // =====================================================
    // 3️⃣ RECALCULATE PRICING
    // =====================================================

    items = await this.pricingService.recalculateQuoteItems(
      tenantId,
      items
    );

    // =====================================================
    // 4️⃣ CUSTOMER NAME CHANGE DETECTION
    // =====================================================

    const newCustomerName = body.customerName ?? quote.customerName;

    if (newCustomerName !== quote.customerName) {
      changes.push({
        type: "QUOTE",
        field: "customerName",
        before: quote.customerName,
        after: newCustomerName,
      });
    }

    console.log("changes -->",changes);

    // =====================================================
    // 5️⃣ NO CHANGE → RETURN EARLY
    // =====================================================

    if (changes.length === 0) {
      return quote;
    }

    // =====================================================
    // 6️⃣ INCREMENT VERSION
    // =====================================================

    const newVersion = quote.version + 1;

    const updated = await tx.quote.update({
      where: { id: quoteId },
      data: {
        customerName: newCustomerName,
        items: items as Prisma.InputJsonValue,
        total: items.summary.total,
        version: newVersion,
      },
    });

    // =====================================================
    // 7️⃣ STORE HISTORY (SMART)
    // =====================================================

    await tx.quoteHistory.create({
      data: {
        quoteId,
        tenantId,
        userId,
        version: newVersion,
        action: "QUOTE_UPDATED",
        snapshot: updated as Prisma.InputJsonValue, // optional rollback
        changes: changes as Prisma.InputJsonValue,  // 🔥 intelligent log
      },
    });

    return updated;
  });
}



async updateWindowDiscount(
  tenantId: string,
  quoteId: string,
  index: number,
  body: { discountType: "AMOUNT" | "PERCENT"; discountValue: number }
) {
  const quote = await this.prisma.quote.findFirst({ where: { id: quoteId, tenantId } });
  if (!quote) throw new Error("Quote not found");
  if (quote.isLocked) throw new Error("Quote is locked. Cannot modify.");

  const items = getQuoteItemsV2(quote);

  // snapshot BEFORE
  await this.prisma.quoteHistory.create({
    data: {
      quoteId: quote.id,
      tenantId,
      action: "WINDOW_DISCOUNT_UPDATED",
      snapshot: items as Prisma.InputJsonValue,
    },
  });

  const liIndex = getNthProductLineItemIndex(items, index);
  if (liIndex === -1) throw new Error("Window not found");

  const win = items.lineItems[liIndex];

  const discountAmount = calculateDiscount(
    Number(win.breakdown.subtotal),
    body.discountType,
    body.discountValue
  );

  const discountedSubtotal = Number(win.breakdown.subtotal) - discountAmount;
  const tax = (discountedSubtotal * Number(win.breakdown.taxPercent ?? 0)) / 100;

  win.breakdown = {
    ...win.breakdown,
    discountType: body.discountType,
    discountValue: body.discountValue,
    discountAmount,
    discountedSubtotal,
    tax,
    total: discountedSubtotal + tax,
  };

  recomputeQuoteSummary(items);

  return this.prisma.quote.update({
    where: { id: quoteId },
    data: {
      items: items as Prisma.InputJsonValue,
      total: items.summary.total,
    },
  });
}


async updateWindow(
  tenantId: string,
  quoteId: string,
  index: number,
  body: { width?: number; height?: number; windowType?: string; glassType?: string; mesh?: boolean }
) {
  const quote = await this.prisma.quote.findFirst({ where: { id: quoteId, tenantId } });
  if (!quote) throw new Error("Quote not found");
  if (quote.isLocked) throw new Error("Quote is locked. Cannot modify.");

  const items = getQuoteItemsV2(quote);

  // snapshot BEFORE
  await this.prisma.quoteHistory.create({
    data: {
      quoteId: quote.id,
      tenantId,
      action: "WINDOW_UPDATED",
      snapshot: items as Prisma.InputJsonValue,
    },
  });

  const liIndex = getNthProductLineItemIndex(items, index);
  if (liIndex === -1) throw new Error("Window not found");

  const win = items.lineItems[liIndex];

  // update input
  win.input = { ...win.input, ...body };

  // recalc pricing
  const price = await this.pricingService.calculate(tenantId, win.input);

  // reapply existing discount
  const discountAmount = calculateDiscount(
    price.subtotal,
    win.breakdown.discountType ?? "AMOUNT",
    win.breakdown.discountValue ?? 0
  );

  const discountedSubtotal = price.subtotal - discountAmount;
  const tax = (discountedSubtotal * price.taxPercent) / 100;

  win.breakdown = {
    ...win.breakdown,
    area: price.area,
    profileCost: price.profileCost,
    glassCost: price.glassCost,
    meshCost: price.meshCost,
    hardwareCost: price.hardwareCost,
    subtotal: price.subtotal,
    discountAmount,
    discountedSubtotal,
    tax,
    taxPercent: price.taxPercent,
    total: discountedSubtotal + tax,
  };

  // keep quote taxPercent aligned (if you want)
  items.summary.taxPercent = price.taxPercent;

  recomputeQuoteSummary(items);

  return this.prisma.quote.update({
    where: { id: quoteId },
    data: {
      items: items as Prisma.InputJsonValue,
      total: items.summary.total,
    },
  });
}



async getHistory(tenantId: string, quoteId: string) {
  return this.prisma.quoteHistory.findMany({
    where: {
      quoteId,
      tenantId,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

async deleteQuote(tenantId: string, quoteId: string) {
  const quote = await this.prisma.quote.findFirst({
    where: { id: quoteId, tenantId },
  });

  if (!quote) throw new Error("Quote not found");
  if (quote.isLocked) {
    throw new Error("Cannot delete ordered quote");
  }

  await this.prisma.quote.update({
    where: { id: quoteId },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
    },
  });

 const items = quote.items as unknown as QuoteItemsV2;

const v2 = getQuoteItemsV2(quote);

await this.prisma.quoteHistory.create({
  data: {
    quoteId,
    action: "QUOTE_DELETED",
    tenantId,
    snapshot: {
      customerName: quote.customerName,
      total: v2.summary?.total ?? quote.total,
    } as Prisma.InputJsonValue,
  },
});

}



async updateLabour(
  tenantId: string,
  quoteId: string,
  index: number,
  body: {
    name?: string;
    qty?: number;
    unit?: "hours" | "nos";
  }
) {
  const quote = await this.prisma.quote.findFirst({
    where: { id: quoteId, tenantId },
  });

  if (!quote) throw new Error("Quote not found");
  if (quote.isLocked) throw new Error("Quote is locked");

  const items = getQuoteItemsV2(quote);
  const li = items.lineItems[index];

  if (!li || !["LABOUR", "SERVICE"].includes(li.type)) {
    throw new Error("Labour / Service item not found");
  }

  // snapshot BEFORE
  await this.prisma.quoteHistory.create({
    data: {
      quoteId,
      tenantId,
      action: "LABOUR_UPDATED",
      snapshot: items as Prisma.InputJsonValue,
    },
  });

  li.name = body.name ?? li.name;
  li.qty = body.qty ?? li.qty;
  li.unit = body.unit ?? li.unit;

  // simple pricing (can move to pricing table later)
  const ratePerUnit = li.input?.rate ?? 0;
  const subtotal = (li.qty ?? 0) * ratePerUnit;

  li.breakdown = {
    subtotal,
    tax: 0,
    total: subtotal,
  };

  recomputeQuoteSummary(items);

  return this.prisma.quote.update({
    where: { id: quoteId },
    data: {
      items: items as Prisma.InputJsonValue,
      total: items.summary.total,
    },
  });
}


async deleteLineItem(tenantId: string, quoteId: string, index: number) {
  const quote = await this.prisma.quote.findFirst({ where: { id: quoteId, tenantId } });
  if (!quote) throw new Error("Quote not found");
  if (quote.isLocked) throw new Error("Quote is locked");

  const items = getQuoteItemsV2(quote);
  if (!items.lineItems[index]) throw new Error("Item not found");

  await this.prisma.quoteHistory.create({
    data: {
      quoteId,
      tenantId,
      action: "LINE_ITEM_DELETED",
      snapshot: items as Prisma.InputJsonValue,
    },
  });

  items.lineItems.splice(index, 1);
  recomputeQuoteSummary(items);

  return this.prisma.quote.update({
    where: { id: quoteId },
    data: {
      items: items as Prisma.InputJsonValue,
      total: items.summary.total,
    },
  });
}


async bulkDelete(tenantId: string, ids: string[]) {
  const quotes = await this.prisma.quote.findMany({
    where: {
      tenantId,
      id: { in: ids },
      isLocked: false,
      isDeleted: false,
    },
  });

  const validIds = quotes.map((q) => q.id);

  await this.prisma.quote.updateMany({
    where: {
      id: { in: validIds },
    },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
    },
  });

  return { deletedCount: validIds.length };
}

async getQuoteById(tenantId: string, id: string) {
  const quote = await this.prisma.quote.findFirst({
    where: {
      id,
      tenantId,
      isDeleted: false,
    },
  });

  if (!quote) {
    throw new Error("Quote not found");
  }

  return quote;
}



async getProfitReport(
  tenantId: string,
  params: { from?: string; to?: string }
) {
  const from = params.from ? new Date(params.from) : new Date(new Date().setDate(new Date().getDate() - 30));
  const to = params.to ? new Date(params.to) : new Date();

  const quotes = await this.prisma.quote.findMany({
    where: {
      tenantId,
      isDeleted: false,
      createdAt: { gte: from, lte: to },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      customerName: true,
      createdAt: true,
      items: true,
      total: true,
    },
  });

  const rows: ProfitReportRow[] = quotes.map((q) => {
    const items = asObject(q.items);
    const lineItems = Array.isArray(items.lineItems) ? items.lineItems : [];

    let revenue = 0;
    let cost = 0;

    for (const li of lineItems) {
      const b = asObject(li.breakdown);

      // ✅ new engine fields (preferred)
      const sell = toNum(b.sellSubtotal ?? b.subtotal ?? 0);
      const cst = toNum(b.costSubtotal ?? 0);

      // for labour/service/material you might not have costSubtotal yet
      revenue += sell;
      cost += cst;
    }

    // If summary has totals, use it as authoritative revenue (optional)
    const summary = asObject(items.summary);
    if (summary.total) {
      // revenue should be subtotal (sell) not total-tax. Keep revenue from sellSubtotal sum.
      // (leave as-is)
    }

    const profit = revenue - cost;
    const marginPercent = revenue > 0 ? (profit / revenue) * 100 : 0;

    return {
      quoteId: q.id,
      customerName: q.customerName,
      createdAt: q.createdAt,
      currency: String(summary.currency ?? "INR"),
      revenue: Math.round(revenue),
      cost: Math.round(cost),
      profit: Math.round(profit),
      marginPercent: Math.round(marginPercent * 100) / 100,
    };
  });

  const totals = rows.reduce(
    (acc, r) => {
      acc.revenue += r.revenue;
      acc.cost += r.cost;
      acc.profit += r.profit;
      return acc;
    },
    { revenue: 0, cost: 0, profit: 0 }
  );

  const overallMarginPercent = totals.revenue > 0 ? (totals.profit / totals.revenue) * 100 : 0;

  return {
    range: { from, to },
    totals: {
      revenue: Math.round(totals.revenue),
      cost: Math.round(totals.cost),
      profit: Math.round(totals.profit),
      marginPercent: Math.round(overallMarginPercent * 100) / 100,
    },
    rows,
  };
}

}
