import { IsArray, IsEnum, IsNumber, IsOptional, Min, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { UpdateWindowLineItemDto } from "./update-window-line-item.dto";
import { DiscountType } from "../quotes.types";

export class UpdateQuoteDto {
  @IsNumber()
  expectedVersion: number;

  @IsOptional()
  @IsEnum(DiscountType)
  discountType?: DiscountType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountValue?: number;

  // ✅ NEW
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  marginPercent?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateWindowLineItemDto)
  windows?: UpdateWindowLineItemDto[];
}