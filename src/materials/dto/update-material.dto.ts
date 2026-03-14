import { IsBoolean, IsNumber, IsOptional, IsString } from "class-validator";

// update-material.dto.ts
export class UpdateMaterialDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  unit?: "kg" | "bag" | "sqft" | "nos";

  @IsOptional()
  @IsNumber()
  rate?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

