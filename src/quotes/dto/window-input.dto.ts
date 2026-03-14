import { IsBoolean, IsEnum, IsNumber, IsString } from "class-validator";

export class WindowInputDto {
  @IsNumber()
  width: number;

  @IsNumber()
  height: number;

  @IsEnum(["sliding", "casement", "fixed", "door"])
  windowType: string;

  @IsEnum(["single", "double", "toughened"])
  glassType: string;

  @IsBoolean()
  mesh: boolean;

   @IsString()
  discountType?: "AMOUNT" | "PERCENT";

  @IsNumber()
  discountValue?: number;
}
