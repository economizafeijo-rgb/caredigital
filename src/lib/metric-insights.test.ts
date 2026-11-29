import { describe, expect, it } from "vitest";
import { analyzeSeries } from "./metric-insights";

describe("analyzeSeries", () => {
  it("resume média, extremos e tendência", () => {
    const r = analyzeSeries(["a", "b", "c", "d", "e", "f"], [100, 100, 120, 140, 150, 160], 130)!;
    expect(r.avg).toBeCloseTo(128.33, 1);
    expect(r.max).toEqual({ label: "f", value: 160 });
    expect(r.min.value).toBe(100);
    expect(r.trend).toBe("subindo");
    expect(r.atGoal).toBe(3);
    expect(r.jump?.diff).toBe(20);
  });
  it("série curta ou plana é estável; vazia é nula", () => {
    expect(analyzeSeries(["a", "b"], [5, 9])!.trend).toBe("estável");
    expect(analyzeSeries(["a", "b", "c"], [80, 80, 80])!.trend).toBe("estável");
    expect(analyzeSeries([], [])).toBeNull();
  });
});
