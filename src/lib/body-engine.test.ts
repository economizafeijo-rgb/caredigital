import { describe, expect, it } from "vitest";
import {
  HOUR,
  caffeineAt,
  caffeineBelowAt,
  carbLoadAt,
  energyBalance,
  fluidBalance,
  restingKcalPerDay,
} from "./body-engine";

const t0 = Date.parse("2026-11-28T08:00:00-05:00");

describe("motor do corpo", () => {
  it("cafeína: absorve em 45 min e cai pela metade a cada 5 h", () => {
    const d = [{ t: t0, mg: 100 }];
    expect(caffeineAt(d, t0)).toBe(0);
    expect(Math.round(caffeineAt(d, t0 + 45 * 60_000))).toBe(100);
    expect(Math.round(caffeineAt(d, t0 + 45 * 60_000 + 5 * HOUR))).toBe(50);
    const below = caffeineBelowAt(d, 50, t0 + HOUR)!;
    expect(below).toBeGreaterThan(t0 + 5 * HOUR);
  });

  it("líquidos: bebida menos urina, suor e perda natural", () => {
    const r = fluidBalance(
      [{ t: t0, ml: 1000 }],
      [{ t: t0 + HOUR, ml: null, volume: "moderado" }],
      [{ t: t0 + HOUR, minutes: 30 }],
      70,
      t0,
      t0 + 2 * HOUR,
    );
    // 1000 − 300 (urina) − 300 (suor) − 70 (2 h × 35 ml)
    expect(Math.round(r.balance)).toBe(330);
  });

  it("energia: Mifflin-St Jeor e exercício", () => {
    expect(restingKcalPerDay({ weightKg: 80, heightCm: 175, age: 40, sex: "masculino" })).toBe(
      1699,
    );
    const e = energyBalance(
      [{ t: t0, carbs: 50, kcal: 600 }],
      [{ t: t0, minutes: 60 }],
      { weightKg: 80, heightCm: 175, age: 40, sex: "m" },
      t0,
      t0 + 24 * HOUR,
    );
    expect(Math.round(e.burned)).toBe(Math.round(1699 * 1.2 + 400));
  });

  it("carboidrato: sobe até 45 min, some em 3 h e o exercício gasta parte", () => {
    const meals = [{ t: t0, carbs: 60, kcal: 500 }];
    expect(carbLoadAt(meals, [], t0 + 45 * 60_000)).toBe(60);
    expect(carbLoadAt(meals, [], t0 + 3 * HOUR)).toBe(0);
    const withWalk = carbLoadAt(meals, [{ t: t0 + 30 * 60_000, minutes: 20 }], t0 + 60 * 60_000);
    expect(withWalk).toBeLessThan(carbLoadAt(meals, [], t0 + 60 * 60_000));
  });
});
