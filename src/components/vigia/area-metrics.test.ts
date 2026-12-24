import { describe, expect, it } from "vitest";
import type { DayMetrics } from "@/lib/day-metrics";
import { AREA_METRICS, METRICS, NO_PULSE, urineOf } from "./area-metrics";
import { jarLevel } from "./objects/jar";

describe("medida de cada área", () => {
  it("área de um serviço mostra só a própria medida", () => {
    expect(AREA_METRICS).toMatchObject({
      hidratacao: ["agua"],
      miccao: ["miccao"],
      cafeina: ["cafeina"],
      lactose: ["lactose"],
      alcool: ["alcool"],
      sono: ["sono"],
      peso: ["peso"],
      medidas: ["peso"],
      medicacao: ["medicacao"],
      suplementos: ["suplementos"],
      atividade: ["atividade", "distancia"],
    });
  });
  it("área sem medida diária não ganha painel de outra", () => {
    expect([...NO_PULSE].sort()).toEqual([
      "batimentos",
      "cardapios",
      "guia",
      "medidas",
      "peso",
      "sintomas",
    ]);
  });
});

describe("frasco da micção", () => {
  const day = (urineLog: { at: string; ml?: number; volume?: string }[]) =>
    ({ extras: { urine: urineLog.length, urineLog } }) as unknown as DayMetrics;
  it("enche pelos ml do dia e sobe com eles", () => {
    expect(jarLevel(0)).toBe(0);
    expect(jarLevel(400)).toBeLessThan(jarLevel(800));
    expect(jarLevel(9000)).toBe(1);
    expect(METRICS.miccao.fill!(day([{ at: "a", ml: 560 }]))).toBe(jarLevel(560));
  });
  it("ida sem ml usa o volume marcado e avisa que é aproximado", () => {
    const d = day([
      { at: "a", ml: 300 },
      { at: "b", volume: "pouco" },
    ]);
    expect(urineOf(d)).toEqual({ ml: 450, exact: false });
    expect(METRICS.miccao.extra!(d)).toBe("cerca de 450 ml no total");
  });
});
