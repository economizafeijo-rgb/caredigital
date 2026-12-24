import { describe, expect, it } from "vitest";
import { buildDay, emptyRaw } from "./day-metrics";
import { intakesFor, sumOf } from "./consumed";

const at = (h: string) => `2026-12-20T${h}:00-05:00`;
const ctx = {
  nowMs: Date.parse(at("23:00")),
  targets: {
    waterMl: 2000,
    kcal: null,
    protein: null,
    carbs: null,
    fat: null,
    objective: null,
    targetWeightKg: null,
  },
};
describe("registros do dia", () => {
  const raw = emptyRaw();
  raw.foods = [
    {
      at: at("12:00"),
      label: "Almoço: 120 g de frango, 130 g de arroz",
      source: "Refeição registrada",
      kcal: 400,
      protein: 40,
      carbs: 36,
      fat: 5,
    },
    {
      at: at("08:00"),
      label: "Café com leite · 200 ml",
      source: "Bebida",
      kcal: 64,
      protein: 3,
      carbs: 5,
      fat: 3,
    },
  ];
  raw.water = [
    { at: at("08:00"), ml: 200, name: "Café com leite" },
    { at: at("10:00"), ml: 300, name: "Água" },
  ];
  raw.urine = [{ at: at("09:00"), ml: 250 }];
  const d = buildDay(raw, "2026-12-20", ctx);

  it("separa a refeição em alimentos sem mudar o total gravado", () => {
    expect(intakesFor(d, "calorias")).toHaveLength(3);
    expect(sumOf(d, "calorias")).toBeCloseTo(464);
    expect(sumOf(d, "proteina")).toBeCloseTo(43);
  });
  it("bebidas não contam a água, líquidos contam tudo, micção tem horário", () => {
    expect(intakesFor(d, "bebidas").map((x) => x.name)).toEqual(["Café com leite"]);
    expect(sumOf(d, "agua")).toBe(500);
    expect(intakesFor(d, "miccao", 9)).toHaveLength(1);
    expect(intakesFor(d, "miccao", 10)).toHaveLength(0);
  });
  it("dia sem registro fica vazio", () => {
    expect(intakesFor(buildDay(raw, "2026-12-19", ctx), "tudo")).toEqual([]);
  });
});
