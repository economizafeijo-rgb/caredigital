import { describe, expect, it } from "vitest";
import { acreAddDays } from "./acre-time";
import { buildBodyLive, KCAL_PER_KG, sumParts } from "./body-live";
import { buildDays, emptyRaw, type PeriodRaw, type Targets } from "./day-metrics";
import { excessesOf } from "./excess";

const profile = { weightKg: 80, heightCm: 175, age: 35, sex: "male" };
const targets: Targets = {
  waterMl: 2500,
  kcal: 2000,
  protein: 100,
  carbs: 220,
  fat: 60,
  objective: null,
  targetWeightKg: null,
};
const START = "2026-06-01";
const day = (n: number) => acreAddDays(START, n);
const at = (n: number, h: number) => `${day(n)}T${String(h).padStart(2, "0")}:00:00-05:00`;
const REST = Math.round(10 * 80 + 6.25 * 175 - 5 * 35 + 5) * 1.2;

function eat(
  raw: PeriodRaw,
  n: number,
  kcal: number,
  extra: { sodium?: number; carbs?: number } = {},
) {
  for (const h of [7, 12, 19])
    raw.foods.push({
      at: at(n, h),
      label: "Refeição",
      source: "Refeição registrada",
      kcal: kcal / 3,
      protein: 30,
      carbs: (extra.carbs ?? 210) / 3,
      fat: 20,
      grams: 400,
      sodiumMg: (extra.sodium ?? 1800) / 3,
      sugarG: 10,
      satFatG: 5,
    });
}
const run = (raw: PeriodRaw, last: number, hour = 22) => {
  const nowMs = Date.parse(at(last, hour));
  return buildBodyLive({
    days: buildDays(raw, START, day(last), { targets, nowMs }),
    weights: raw.weights,
    profile,
    nowMs,
  });
};

describe("peso ao vivo", () => {
  it("sem pesagem não inventa um peso", () => {
    const raw = emptyRaw();
    eat(raw, 0, 2000);
    expect(run(raw, 3)).toBeNull();
  });

  it("comer acima do gasto sobe a estimativa; abaixo, desce", () => {
    const more = emptyRaw();
    const less = emptyRaw();
    for (const r of [more, less]) r.weights = [{ day: day(0), kg: 80 }];
    for (let n = 0; n < 10; n++) {
      eat(more, n, REST + 900);
      eat(less, n, REST - 700);
    }
    const up = run(more, 10, 0)!;
    const down = run(less, 10, 0)!;
    expect(up.trend).toBe("subiu");
    expect(up.delta).toBeCloseTo((900 * 10) / KCAL_PER_KG, 1);
    expect(down.trend).toBe("baixou");
    expect(up.lo).toBeLessThan(up.kg);
    expect(sumParts(up.parts)).toBeCloseTo(up.delta, 6);
  });

  it("dia sem registro não vira jejum e aumenta a dúvida", () => {
    const full = emptyRaw();
    const gaps = emptyRaw();
    for (const r of [full, gaps]) r.weights = [{ day: day(5), kg: 80 }];
    for (let n = 0; n < 15; n++) {
      eat(full, n, REST);
      if (n < 7) eat(gaps, n, REST);
    }
    const a = run(full, 15, 0)!;
    const b = run(gaps, 15, 0)!;
    expect(Math.abs(b.delta)).toBeLessThan(0.1);
    expect(b.hi - b.lo).toBeGreaterThan(a.hi - a.lo);
  });

  it("um dia muito salgado sobe o peso por água e volta sozinho", () => {
    const raw = emptyRaw();
    raw.weights = [{ day: day(9), kg: 80 }];
    for (let n = 0; n < 16; n++) eat(raw, n, REST, { sodium: n === 10 ? 4800 : 1800 });
    const l = run(raw, 16, 0)!;
    const p = (n: number) => l.points.find((q) => q.day === day(n))!.kg;
    expect(p(11) - p(10)).toBeGreaterThan(0.5);
    expect(p(16) - p(10)).toBeLessThan(0.1);
  });

  it("aprende com as pesagens: descobre o gasto real e passa a errar menos", () => {
    const raw = emptyRaw();
    // Esta pessoa gasta 350 kcal a menos por dia do que o perfil sugere.
    let kg = 80;
    const wobble = [0.2, -0.25, 0.1, -0.15, 0.25, -0.1, 0.15, -0.2, 0.1, 0, -0.1, 0.2];
    for (let n = 0; n <= 77; n++) {
      if (n % 7 === 0) raw.weights.push({ day: day(n), kg: +(kg + wobble[n / 7]).toFixed(1) });
      const kcal = REST + (n % 2 ? 150 : -150);
      eat(raw, n, kcal);
      kg += (kcal - (REST - 350)) / KCAL_PER_KG;
    }
    const l = run(raw, 77, 8)!;
    expect(l.stage).toBe("ajustado");
    expect(l.learned.burnKcal).toBeLessThan(-230);
    expect(l.learned.burnKcal).toBeGreaterThan(-470);
    expect(l.learned.burnSd).toBeLessThan(150);
    const err = (from: number, to?: number) => {
      const c = l.checks.slice(from, to);
      return c.reduce((t, x) => t + x.error, 0) / c.length;
    };
    expect(Math.abs(err(-5))).toBeLessThan(Math.abs(err(0, 3)));
    // A curva refeita passa pelas pesagens; a da época continua guardada.
    for (const w of raw.weights) {
      const p = l.points.find((q) => q.day === w.day)!;
      expect(p.real).toBe(w.kg);
      expect(p.kg).toBeCloseTo(w.kg, 6);
    }
    expect(l.points.find((q) => q.day === day(7))!.before).not.toBeNull();
  });

  it("peso digitado errado não estraga o que foi aprendido", () => {
    const raw = emptyRaw();
    for (let n = 0; n <= 28; n++) eat(raw, n, REST);
    raw.weights = [
      { day: day(0), kg: 80 },
      { day: day(7), kg: 80.1 },
      { day: day(14), kg: 8 * 13 },
      { day: day(21), kg: 80 },
      { day: day(28), kg: 80 },
    ];
    const l = run(raw, 28, 8)!;
    expect(Math.abs(l.learned.burnKcal)).toBeLessThan(120);
  });

  it("a balança de agora soma o que bebeu e desconta o que urinou", () => {
    const raw = emptyRaw();
    raw.weights = [{ day: day(0), kg: 80 }];
    raw.water = [{ at: at(1, 10), ml: 1000, name: "Água" }];
    const drank = run(raw, 1, 11)!;
    raw.urine = [{ at: at(1, 10), ml: 600 }];
    const after = run(raw, 1, 11)!;
    expect(drank.scaleKg - after.scaleKg).toBeCloseTo(0.6, 5);
    // Água e urina não mudam o peso do corpo, só o da balança naquele momento.
    expect(drank.kg).toBeCloseTo(after.kg, 6);
  });

  it("pesagem feita à noite não conta de novo o que já tinha sido comido", () => {
    const raw = emptyRaw();
    for (let n = 0; n <= 6; n++) eat(raw, n, REST, { sodium: n === 6 ? 5000 : 1800 });
    raw.weights = [{ day: day(6), kg: 80, at: at(6, 21) }];
    expect(Math.abs(run(raw, 6, 21)!.delta)).toBeLessThan(0.02);
  });
});

it("excessos vêm do mais estourado ao mais tranquilo e só com limite que vale", () => {
  const raw = emptyRaw();
  eat(raw, 0, 2100, { sodium: 4000 });
  const d = buildDays(raw, START, START, { targets, nowMs: Date.parse(at(0, 22)) })[0];
  const list = excessesOf(d, targets, { caffeineDayMg: 400, lactoseDayG: null });
  expect(list[0]).toMatchObject({ key: "sal", level: "severe" });
  expect(list[0].value).toBeCloseTo(10);
  expect(list.some((e) => e.key === "lactose")).toBe(false);
  // 5% acima da meta de calorias não é tratado como excesso.
  expect(list.find((e) => e.key === "calorias")?.level).toBe("near");
});
