import { isLiquid, typicalPortion } from "./food-parser";
import type { Ingredient } from "./nutrition-catalog";

export type PortionUnit = {
  key: string;
  label: string;
  /** Quantos gramas (ou ml) vale uma unidade. */
  base: number;
  step: number;
};
export const MAX_PORTION = 2000;

export const foodIsLiquid = (f: Pick<Ingredient, "id" | "group">) =>
  f.group === "bebidas" || isLiquid(f.id);
export const baseUnit = (f: Pick<Ingredient, "id" | "group">) => (foodIsLiquid(f) ? "ml" : "g");
export const startAmount = (f: Pick<Ingredient, "id" | "group">) =>
  f.id === "cha_espinheira_santa" ? 150 : foodIsLiquid(f) ? 200 : typicalPortion(f.id);

/** Medidas caseiras (conversões aproximadas) que fazem sentido para o alimento. */
export function portionUnits(f: Pick<Ingredient, "id" | "group">): PortionUnit[] {
  if (foodIsLiquid(f))
    return [
      ...(f.id === "cha_espinheira_santa"
        ? [{ key: "pequena", label: "Xícara pequena", base: 150, step: 0.5 } as PortionUnit]
        : []),
      { key: "copo", label: "Copo", base: 200, step: 0.5 },
      { key: "xicara", label: "Xícara", base: 240, step: 0.5 },
      { key: "garrafa", label: "Garrafa", base: 500, step: 0.5 },
      { key: "colher", label: "Colher de sopa", base: 15, step: 1 },
      { key: "base", label: "Mililitros", base: 1, step: 50 },
    ];
  return [
    { key: "porcao", label: "Porção", base: typicalPortion(f.id), step: 0.5 },
    { key: "colher", label: "Colher de sopa", base: 25, step: 1 },
    { key: "concha", label: "Concha", base: 100, step: 0.5 },
    { key: "xicara", label: "Xícara", base: 160, step: 0.5 },
    { key: "fatia", label: "Fatia", base: 30, step: 1 },
    { key: "base", label: "Gramas", base: 1, step: 10 },
  ];
}

export const clampPortion = (v: number) =>
  Math.min(MAX_PORTION, Math.max(1, Math.round((Number.isFinite(v) ? v : 1) * 10) / 10));
