import { describe, expect, it } from "vitest";
import { habitAdvice, summarizeHabits, type DayRisk } from "./nutrition-habits";
import type { RiskInfo } from "./nutrition-risk";

const risk = (pct: number, name = "Pão francês"): RiskInfo => ({
  key: "sodium",
  label: "Sódio",
  unit: "mg",
  value: pct * 2000,
  limit: 2000,
  pct,
  level: pct >= 1.3 ? "severe" : pct >= 1 ? "over" : pct >= 0.8 ? "near" : "ok",
  left: Math.max(0, 2000 - pct * 2000),
  culprits: [{ id: "pao", name, amount: pct * 1000 }],
});
const day = (d: number, pct: number): DayRisk => ({
  day: `2026-12-0${d}`,
  risks: [risk(pct)],
});

describe("summarizeHabits", () => {
  it("conta dias acima do limite e a média sem o dia de hoje", () => {
    const [row] = summarizeHabits([day(1, 1.5), day(2, 0.5), day(3, 1.2), day(4, 2)], "2026-12-04");
    expect(row.days).toBe(4);
    expect(row.daysOver).toBe(3);
    expect(row.avgPct).toBeCloseTo((1.5 + 0.5 + 1.2) / 3);
    expect(row.topSource).toBe("Pão francês");
  });
  it("só indica tendência com 6 dias completos", () => {
    expect(summarizeHabits([day(1, 1), day(2, 1)], "2026-12-09")[0].trend).toBeNull();
    const worse = [1, 1, 1, 1.6, 1.6, 1.6].map((p, i) => day(i + 1, p));
    expect(summarizeHabits(worse, "2026-12-09")[0].trend).toBe("piorando");
    const better = [1.6, 1.6, 1.6, 1, 1, 1].map((p, i) => day(i + 1, p));
    expect(summarizeHabits(better, "2026-12-09")[0].trend).toBe("melhorando");
  });
  it("orienta só quando o excesso é recorrente", () => {
    const rows = summarizeHabits([day(1, 1.5), day(2, 1.4), day(3, 0.5)], "2026-12-09");
    expect(habitAdvice(rows)).toContain("2 de 3 dias");
    expect(
      habitAdvice(summarizeHabits([day(1, 1.5), day(2, 0.5), day(3, 0.4)], "2026-12-09")),
    ).toBeNull();
  });
});
