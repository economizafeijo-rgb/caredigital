import { describe, expect, it } from "vitest";
import { dayTempStats, tempLiquidLink } from "./weather";

const temps: Record<string, number> = {};
const liq = new Map<string, number>();
for (let i = 1; i <= 8; i++) {
  const day = `2026-11-0${i}`;
  for (const h of ["10", "14"]) temps[`${day}T${h}`] = 20 + i * 2;
  liq.set(day, 1500 + i * 150);
}
describe("clima x líquidos", () => {
  it("calcula média, máxima e mínima do dia", () => {
    expect(dayTempStats({ "2026-11-01T10": 20, "2026-11-01T14": 30 }, "2026-11-01")).toEqual({
      avg: 25,
      max: 30,
      min: 20,
    });
    expect(dayTempStats({}, "2026-11-01")).toBeNull();
  });
  it("acha relação positiva quando dias quentes têm mais líquido", () => {
    const l = tempLiquidLink(temps, liq)!;
    expect(l.r).toBeGreaterThan(0.95);
    expect(l.hotMl).toBeGreaterThan(l.coolMl);
  });
  it("não conclui com poucos dias", () => {
    expect(tempLiquidLink(temps, new Map([["2026-11-01", 1500]]))).toBeNull();
  });
});
