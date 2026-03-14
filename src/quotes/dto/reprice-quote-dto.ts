import {
  ValidateNested,
  IsEnum,
  IsNumber,
  Min,
  IsInt,
} from "class-validator";
import { Type } from "class-transformer";
import { DiscountType } from "../quotes.types";
import { UpdateWindowLineItemDto } from "./update-window-line-item.dto";

export class RepriceQuoteDto {
  @IsInt()
  expectedVersion: number;

  @ValidateNested({ each: true })
  @Type(() => UpdateWindowLineItemDto)
  windows: UpdateWindowLineItemDto[];

  @IsEnum(DiscountType)
  discountType: DiscountType;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountValue: number;
}