import { expect, it } from "vitest";
import { acreStartOfDay } from "./acre-time";
import type { BodyLive } from "./body-live";
import type { DayMetrics } from "./day-metrics";
import {
  minutesToBurn,
  pulseAt,
  pulseCurve,
  pulseHours,
  pulsePace,
  weightPulse,
} from "./weight-pulse";

const day = "2026-12-24";
const from = acreStartOfDay(day).getTime();
const noon = from + 12 * 3_600_000;
const make = (kcal: number, logged = true) =>
  ({
    kg: 80,
    lo: 79.5,
    hi: 80.5,
    restPerDay: 1800,
    usualKcal: 2100,
    effects: [{ day, kcal, burn: 900, logged }],
  }) as unknown as BodyLive;
const meal = (kcal: number, h: number) => ({
  at: new Date(from + h * 3_600_000).toISOString(),
  label: "Almoço",
  source: "Refeição",
  kcal,
  protein: 0,
  carbs: 0,
  fat: 0,
});
const today = (...foods: ReturnType<typeof meal>[]) => ({ day, foods }) as unknown as DayMetrics;

it("sem comer, o peso cai sozinho entre uma conta e outra", () => {
  const a = weightPulse(make(0), today(), noon, noon)!;
  const b = weightPulse(make(0), today(), noon, noon + 3_600_000)!;
  expect(a.state).toBe("perdendo");
  expect(b.burned - a.burned).toBeCloseTo(75, 5);
  expect((a.kg - b.kg) * 1000).toBeCloseTo(75 / 7.7, 5);
});
it("comer mais do que gastou vira ganho, e a curva termina no saldo de agora", () => {
  const p = weightPulse(make(1500), today(meal(1000, 8), meal(500, 11)), noon, noon)!;
  expect(p.state).toBe("ganhando");
  expect(p.grams).toBeCloseTo(600 / 7.7, 5);
  const c = pulseCurve(p, from);
  expect(c.at(-1)!.g).toBeCloseTo(p.grams, 5);
  expect(c[2].g - c[1].g).toBeCloseTo(1000 / 7.7, 5);
});
it("faltando registros, a comida segue a média da pessoa", () => {
  const p = weightPulse(make(1050, false), today(), noon, noon + 3_600_000)!;
  expect(p.logged).toBe(false);
  expect(p.eaten).toBeCloseTo(1050 + 2100 / 24, 5);
  expect(p.end).toBeCloseTo((2100 - 1800) / 7.7, 5);
});
it("um dia que virou não usa a conta de ontem", () => {
  expect(weightPulse(make(0), { ...today(), day: "2026-12-25" }, noon, noon)).toBeNull();
  expect(minutesToBurn(125, 1.25)).toBe(100);
});
it("a balança volta a qualquer horário do dia e as horas somam o saldo", () => {
  const p = weightPulse(make(1500), today(meal(1000, 8), meal(500, 11)), noon, noon)!;
  const early = pulseAt(p, from, from + 9 * 3_600_000);
  expect(early.foods).toHaveLength(1);
  expect(early.eaten).toBe(1000);
  expect(early.burned).toBeCloseTo((900 * 9) / 12, 5);
  expect(pulseAt(p, from, noon).grams).toBeCloseTo(p.grams, 5);
  const hours = pulseHours(p, from);
  expect(hours[8].in).toBeCloseTo(1000 / 7.7, 5);
  expect(hours[13].out).toBe(0);
  expect(hours.reduce((s, h) => s + h.in - h.out, 0)).toBeCloseTo(p.grams, 1);
});
it("diz quando empata e o que o corpo gastou desde a última refeição", () => {
  const up = pulsePace(weightPulse(make(1500), today(meal(1000, 8), meal(500, 11)), noon, noon)!);
  expect(up.perHour).toBeCloseTo(75 / 7.7, 5);
  expect(up.last!.minutes).toBeCloseTo(60, 5);
  expect(up.last!.grams).toBeCloseTo(75 / 7.7, 5);
  expect("at" in up.even && up.even.at).toBeCloseTo(noon + (600 / 75) * 3_600_000, 0);
  const down = pulsePace(weightPulse(make(500), today(meal(500, 8)), noon, noon)!);
  expect(down.even).toEqual({ kcal: 400 });
});
