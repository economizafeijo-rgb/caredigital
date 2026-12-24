import { describe, expect, it } from "vitest";
import {
  lastOfWeek,
  monthlyChange,
  simulateGoal,
  weekdayPattern,
  weighingCalendar,
  weightJourney,
  type Weighing,
} from "./weight-journey";

const w = (day: string, kg: number): Weighing => ({ id: day, day, kg, cm: 170 });

describe("caminho até a meta", () => {
  it("mede o progresso e o dia de cada etapa", () => {
    const j = weightJourney([w("2026-01-01", 90), w("2026-02-01", 87), w("2026-03-01", 85)], 80)!;
    expect(j.pct).toBe(50);
    expect(j.left).toBe(5);
    expect(j.milestones.map((m) => m.reached)).toEqual(["2026-02-01", "2026-03-01", null, null]);
  });
  it("vale também para quem quer ganhar peso", () => {
    const j = weightJourney([w("2026-01-01", 50), w("2026-02-01", 56)], 55)!;
    expect(j.done).toBe(true);
    expect(j.pct).toBe(100);
  });
  it("não anda para trás do início nem inventa meta", () => {
    expect(weightJourney([w("2026-01-01", 90), w("2026-02-01", 92)], 80)!.pct).toBe(0);
    expect(weightJourney([w("2026-01-01", 90)], null)).toBeNull();
  });
});

describe("agrupamentos", () => {
  const list = [
    w("2026-01-05", 90),
    w("2026-01-07", 89.6),
    w("2026-01-30", 88),
    w("2026-02-10", 89),
  ];
  it("resume por semana e por mês", () => {
    expect(lastOfWeek(list).map((p) => p.day)).toEqual(["2026-01-07", "2026-01-30", "2026-02-10"]);
    expect(monthlyChange(list).map((m) => m.delta)).toEqual([-2, 1]);
  });
  it("dia da semana sem medida fica sem valor", () => {
    const p = weekdayPattern(list);
    expect(p[3].count).toBe(1); // quarta, 07/01
    expect(p[0].diff).toBeNull();
  });
  it("uma queda constante não deixa nenhum dia abaixo da média", () => {
    const steady = Array.from({ length: 20 }, (_, i) =>
      w(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), 90 - i * 0.1),
    );
    for (const d of weekdayPattern(steady)) expect(Math.abs(d.diff!)).toBeLessThan(0.01);
  });
  it("o calendário termina na semana de hoje", () => {
    const c = weighingCalendar(list, "2026-02-11", 6);
    expect(c).toHaveLength(6);
    expect(c[5][1]).toEqual({ day: "2026-02-10", done: true, future: false });
    expect(c[5][6].future).toBe(true);
  });
});

describe("simulação", () => {
  const base = { kg: 90, target: 81, pace: 0.005, minKcal: 1500, today: "2026-01-01" };
  it("calcula semanas, data e calorias", () => {
    const s = simulateGoal({ ...base, maintenance: 2500 })!;
    expect(s.perWeek).toBeCloseTo(-0.45);
    expect(s.weeks).toBe(20);
    expect(s.day).toBe("2026-05-21");
    expect(s.kcal).toBe(2010);
    expect(s.curve.at(-1)!.kg).toBe(81);
  });
  it("nunca propõe menos que o mínimo de calorias: reduz o ritmo", () => {
    const s = simulateGoal({ ...base, pace: 0.01, maintenance: 1900 })!;
    expect(s.kcal).toBe(1500);
    expect(s.slowed).toBe(true);
    expect(Math.abs(s.perWeek)).toBeLessThan(0.4);
  });
  it("não simula quando já está na meta ou o corte seguro não existe", () => {
    expect(simulateGoal({ ...base, target: 90, maintenance: 2500 })).toBeNull();
    expect(simulateGoal({ ...base, maintenance: 1450 })).toBeNull();
  });
});
