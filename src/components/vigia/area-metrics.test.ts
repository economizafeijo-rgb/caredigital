import { describe, expect, it } from "vitest";
import { AREA_METRICS } from "./area-metrics";

describe("medida de cada área", () => {
  it("a área abre na própria medida", () => {
    const own = {
      hidratacao: "agua",
      miccao: "miccao",
      cafeina: "cafeina",
      lactose: "lactose",
      alcool: "alcool",
      sono: "sono",
      peso: "peso",
      medicacao: "medicacao",
      suplementos: "suplementos",
      atividade: "atividade",
      alimentacao: "calorias",
    } as const;
    for (const [area, metric] of Object.entries(own))
      expect(AREA_METRICS[area as keyof typeof own][0]).toBe(metric);
  });
  it("água não aparece no painel de micção", () => {
    expect(AREA_METRICS.miccao).not.toContain("agua");
  });
});
