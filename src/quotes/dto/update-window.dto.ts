import { IsBoolean, IsNumber, IsOptional, IsString, Min } from "class-validator";
import { Type } from "class-transformer";

export class UpdateWindowDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  width?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  height?: number;

  @IsOptional()
  @IsString()
  windowType?: string;

  @IsOptional()
  @IsString()
  glassType?: string;

  @IsOptional()
  @IsBoolean()
  mesh?: boolean;
}