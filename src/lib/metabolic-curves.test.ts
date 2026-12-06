import { describe, expect, it } from "vitest";
import { detectAlcohol } from "./intake-detect";
import {
  FAT_KINETICS,
  LACTOSE_KINETICS,
  PROTEIN_KINDS,
  bacBand,
  bacSeries,
  glucoseDelta,
  loadAt,
  proteinKind,
} from "./metabolic-curves";
import { singleDose } from "./drug-kinetics";

const T0 = Date.UTC(2026, 0, 10, 20, 0);
const H = 3_600_000;

describe("álcool (Widmark)", () => {
  it("detecta o álcool de uma lata de cerveja", () => {
    const a = detectAlcohol("Cerveja Skol (contém álcool)", 350);
    expect(a?.g).toBeGreaterThan(12.5);
    expect(a?.g).toBeLessThan(14);
    expect(detectAlcohol("cerveja sem álcool", 350)).toBeNull();
    expect(detectAlcohol("vinagre de vinho tinto", 15)).toBeNull();
    expect(detectAlcohol("suco de laranja", 300)).toBeNull();
  });
  it("2 latas, homem de 70 kg: pico perto de 0,5 g/L e zera em horas", () => {
    const doses = [
      { t: T0, g: 13.3 },
      { t: T0, g: 13.3 },
    ];
    const s = bacSeries(doses, { weightKg: 70, sex: "masculino" }, T0 - H, T0 + 12 * H);
    const peak = Math.max(...s.map((p) => p.v));
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThan(0.56);
    expect(s[s.length - 1].v).toBe(0);
    expect(bacBand(0.7).tone).toBe("danger");
  });
  it("mulher chega a um pico maior com a mesma dose", () => {
    const d = [{ t: T0, g: 30 }];
    const m = Math.max(...bacSeries(d, { weightKg: 70, sex: "m" }, T0, T0 + 6 * H).map((p) => p.v));
    const f = Math.max(...bacSeries(d, { weightKg: 70, sex: "f" }, T0, T0 + 6 * H).map((p) => p.v));
    expect(f).toBeGreaterThan(m);
  });
  it("conta dose de ontem à noite", () => {
    const s = bacSeries([{ t: T0, g: 40 }], { weightKg: 70, sex: "m" }, T0 + 2 * H, T0 + 4 * H);
    expect(s[0].v).toBeGreaterThan(0.2);
  });
});

describe("glicose", () => {
  const meal = { t: T0, carbs: 50, fiber: 3, fat: 10, protein: 20, liquid: false };
  it("50 g de carboidrato: pico moderado em ~1 h e volta em 4 h", () => {
    const peak = Math.max(
      ...Array.from({ length: 48 }, (_, i) => glucoseDelta([meal], [], 70, T0 + i * 5 * 60_000)),
    );
    expect(peak).toBeGreaterThan(25);
    expect(peak).toBeLessThan(55);
    expect(glucoseDelta([meal], [], 70, T0 + 4 * H)).toBeLessThan(3);
  });
  it("gordura atrasa e caminhada reduz o pico", () => {
    const base = glucoseDelta([meal], [], 70, T0 + 0.7 * H);
    const walk = glucoseDelta([meal], [{ t: T0 + 20 * 60_000, minutes: 15 }], 70, T0 + 0.7 * H);
    expect(walk).toBeLessThan(base);
  });
});

describe("proteína, gordura e lactose", () => {
  it("cada curva chega ao pico de 1 por grama", () => {
    for (const k of [...Object.values(PROTEIN_KINDS), FAT_KINETICS, LACTOSE_KINETICS]) {
      let peak = 0;
      for (let h = 0.05; h < 12; h += 0.05) peak = Math.max(peak, singleDose(k, h));
      expect(peak).toBeGreaterThan(0.97);
      expect(peak).toBeLessThan(1.03);
    }
  });
  it("whey chega antes que caseína; sem dose, nada", () => {
    const at = T0 + 1 * H;
    const w = loadAt([{ t: T0, g: 25, kind: PROTEIN_KINDS.whey }], PROTEIN_KINDS.mista, at);
    const c = loadAt([{ t: T0, g: 25, kind: PROTEIN_KINDS.caseina }], PROTEIN_KINDS.mista, at);
    expect(w).toBeGreaterThan(c);
    expect(loadAt([], FAT_KINETICS, at)).toBe(0);
  });
  it("reconhece o tipo de proteína", () => {
    expect(proteinKind("shake de whey com banana")).toBe("whey");
    expect(proteinKind("2 ovos mexidos")).toBe("ovo");
    expect(proteinKind("arroz, feijão e frango")).toBe("vegetal");
    expect(proteinKind("bife acebolado")).toBe("mista");
  });
});

describe("álcool com comida", () => {
  it("pico menor e mais tardio com refeição", () => {
    const t0 = Date.parse("2026-11-30T20:00:00Z");
    const peak = (withFood: boolean) =>
      Math.max(
        ...bacSeries(
          [{ t: t0, g: 28, withFood }],
          { weightKg: 70, sex: "m" },
          t0,
          t0 + 6 * 3_600_000,
        ).map((p) => p.v),
      );
    expect(peak(true)).toBeLessThan(peak(false) * 0.7);
  });
});

describe("estágios do álcool", () => {
  it("acha entrada e saída de cada estágio", async () => {
    const { stageWindows, stageAt } = await import("./metabolic-curves");
    const s = [0, 0.1, 0.4, 0.7, 0.4, 0.1, 0].map((v, i) => ({ t: i * 600_000, v }));
    const w = stageWindows(s);
    expect(w.find((x) => x.key === "desinibicao")).toMatchObject({
      enter: 1_200_000,
      leave: 2_400_000,
    });
    expect(w.find((x) => x.key === "embriaguez")?.enter).toBeNull();
    expect(stageAt(0.7)?.key).toBe("descoordenacao");
    expect(stageAt(0)).toBeNull();
  });
});
