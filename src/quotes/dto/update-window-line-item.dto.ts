import {
  IsEnum,
  IsNumber,
  IsBoolean,
  IsOptional,
  Min,
} from "class-validator";
import { Type } from "class-transformer";

export enum WindowType {
  SLIDING = "SLIDING",
  CASEMENT = "CASEMENT",
  FIXED = "FIXED",
  DOOR = "DOOR",
}

export enum GlassType {
  SINGLE = "SINGLE",
  DOUBLE = "DOUBLE",
  TOUGHENED = "TOUGHENED",
}

export class UpdateWindowLineItemDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  width: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  height: number;

  @IsEnum(WindowType)
  windowType: WindowType;

  @IsEnum(GlassType)
  glassType: GlassType;

  @IsBoolean()
  mesh: boolean;
}