import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from "class-validator";
import { Type } from "class-transformer";
import {
  LineItemType,
  ProductCategory,
  DiscountType,
} from "../quotes.types";

export class LineItemDto {
  @IsEnum(LineItemType)
  type: LineItemType;

  // ================= PRODUCT =================

  @IsOptional()
  @IsEnum(ProductCategory)
  category?: ProductCategory;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  width?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  height?: number;

  @IsOptional()
  @IsString()
  windowType?: string;

  @IsOptional()
  @IsString()
  glassType?: string;

  @IsOptional()
  mesh?: boolean;

  // ================= LABOUR / MATERIAL =================

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  qty?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  rate?: number;

  @IsOptional()
  @IsString()
  unit?: "hours" | "nos";

  @IsOptional()
  @IsString()
  materialId?: string;

  // ================= COMMON =================

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(DiscountType)
  discountType?: DiscountType;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  discountValue?: number;
}