import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

// create-material.dto.ts
export class CreateMaterialDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  unit: "kg" | "bag" | "sqft" | "nos";

  @IsNumber()
  rate: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

