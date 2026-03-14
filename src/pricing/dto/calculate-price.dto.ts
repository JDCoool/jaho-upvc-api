export type WindowType = "SLIDING" | "CASEMENT" | "FIXED" | "DOOR";

export interface CalculatePriceDto {
  width: number;      // in feet
  height: number;     // in feet
  windowType: WindowType;
  glassType: "SINGLE" | "DOUBLE" | "TOUGHENED";
  mesh: boolean;
}
