// ===============================
// CORE TYPES (Pure Domain Types)
// ===============================



export enum DiscountType {
  AMOUNT = "AMOUNT",
  PERCENT = "PERCENT",
}

export enum LineItemType {
  PRODUCT = "PRODUCT",
  LABOUR = "LABOUR",
  SERVICE = "SERVICE",
  MATERIAL = "MATERIAL",
}

export enum ProductCategory {
  WINDOW = "WINDOW",
  DOOR = "DOOR",
  PARTITION = "PARTITION",
  CUSTOM = "CUSTOM",
}

// ===============================
// PRODUCT
// ===============================

export type ProductLineItemInput = {
  type: "PRODUCT";
  category: ProductCategory;
  name: string;

  width: number;
  height: number;

  windowType?: string;
  glassType?: string;
  mesh?: boolean;

  discountType?: DiscountType;
  discountValue?: number;
};

// ===============================
// LABOUR / SERVICE
// ===============================

export type LabourLineItemInput = {
  type: "LABOUR" | "SERVICE";
  name: string;

  qty: number;
  rate: number;
  unit: "hours" | "nos";

  discountType?: DiscountType;
  discountValue?: number;
};

// ===============================
// MATERIAL
// ===============================

export type MaterialLineItemInput = {
  type: "MATERIAL";
  name?: string;

  materialId: string;
  qty: number;

  discountType?: DiscountType;
  discountValue?: number;
};

// ===============================
// UNION
// ===============================

export type LineItemInput =
  | ProductLineItemInput
  | LabourLineItemInput
  | MaterialLineItemInput;