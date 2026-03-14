import { IsEnum, IsNumber, Min } from "class-validator";
import { Type } from "class-transformer";
import { DiscountType } from "../quotes.types";

export class UpdateWindowDiscountDto {
  @IsEnum(DiscountType)
  discountType: DiscountType;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountValue: number;
}