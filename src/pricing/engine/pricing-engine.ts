export type Currency = "INR" | "CAD" | "USD";

export type PricingContext = {
  config: any; // pricingConfig from DB
  currency: Currency;
  marginPercent: number; // default margin (or override)
};

export type ProductInput = {
  width: number;
  height: number;
  windowType?: string;
  glassType?: string;
  mesh?: boolean;
};

export type PricingResult = {
  area: number;

  // ✅ NEW (cost vs sell)
  costProfile: number;
  costGlass: number;
  costMesh: number;
  costHardware: number;
  costSubtotal: number;

  marginPercent: number;
  marginAmount: number;

  sellSubtotal: number;

  tax: number;
  total: number;
  taxPercent: number;

  currency: Currency;

  // ✅ ALIAS (backward compatible)
  profileCost: number;
  glassCost: number;
  meshCost: number;
  hardwareCost: number;
  subtotal: number;
};

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export class PricingEngine {
  static calculateProduct(ctx: PricingContext, input: ProductInput): PricingResult {
    const { config, currency } = ctx;

    const width = Number(input.width);
    const height = Number(input.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error("Invalid dimensions");
    }

    const area = width * height;

    const windowType = (input.windowType ?? "SLIDING").toUpperCase();
    const glassType = (input.glassType ?? "SINGLE").toUpperCase();

    const profileRateMap: Record<string, number> = {
      SLIDING: Number(config.slidingRate),
      CASEMENT: Number(config.casementRate),
      FIXED: Number(config.fixedRate),
      DOOR: Number(config.doorRate),
    };

    const glassRateMap: Record<string, number> = {
      SINGLE: Number(config.glassSingle),
      DOUBLE: Number(config.glassDouble),
      TOUGHENED: Number(config.glassToughened),
    };

    const hardwareMap: Record<string, number> = {
      SLIDING: Number(config.hardwareSliding),
      CASEMENT: Number(config.hardwareCasement),
      FIXED: 0,
      DOOR: Number(config.hardwareDoor),
    };

    const profileRate = profileRateMap[windowType];
    const glassRate = glassRateMap[glassType];
    const hardwareCost = hardwareMap[windowType] ?? 0;

    if (!Number.isFinite(profileRate) || !Number.isFinite(glassRate) || !Number.isFinite(hardwareCost)) {
      throw new Error(`Invalid pricing config for ${windowType}/${glassType}`);
    }

    // ✅ COST components
    const costProfile = area * profileRate;
    const costGlass = area * glassRate;
    const costMesh = input.mesh ? area * Number(config.meshRate ?? 0) : 0;
    const costHardware = hardwareCost;

    const costSubtotal = costProfile + costGlass + costMesh + costHardware;

    // ✅ SELL (margin)
    const marginPercent = Math.max(0, Number(ctx.marginPercent ?? 0));
    const marginAmount = (costSubtotal * marginPercent) / 100;
    const sellSubtotal = costSubtotal + marginAmount;

    const taxPercent = Number(config.taxPercent ?? 0);
    const tax = (sellSubtotal * taxPercent) / 100;
    const total = sellSubtotal + tax;

    const out: PricingResult = {
      area: round2(area),

      costProfile: round2(costProfile),
      costGlass: round2(costGlass),
      costMesh: round2(costMesh),
      costHardware: round2(costHardware),
      costSubtotal: round2(costSubtotal),

      marginPercent: round2(marginPercent),
      marginAmount: round2(marginAmount),
      sellSubtotal: round2(sellSubtotal),

      tax: round2(tax),
      total: round2(total),
      taxPercent: round2(taxPercent),
      currency,

      // ✅ aliases (old code works)
      profileCost: round2(costProfile),
      glassCost: round2(costGlass),
      meshCost: round2(costMesh),
      hardwareCost: round2(costHardware),
      subtotal: round2(sellSubtotal),
    };

    return out;
  }

  static calculateDiscount(subtotal: number, type: "AMOUNT" | "PERCENT", value: number) {
    const v = Number(value ?? 0);
    if (!v || v <= 0) return 0;
    if (type === "PERCENT") return (subtotal * v) / 100;
    return Math.min(v, subtotal);
  }
}