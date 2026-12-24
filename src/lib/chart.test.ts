import { describe, expect, it } from "vitest";
import { axisTicks, runs, smoothPath } from "./chart";

describe("chart", () => {
  it("interrompe a linha nos dias sem registro", () => {
    expect(runs([1, 2, null, null, 3])).toEqual([[1, 2], [3]]);
    expect(runs([null])).toEqual([]);
  });
  it("cobre o maior valor com marcas redondas", () => {
    expect(axisTicks(9.4)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(axisTicks(2000)).toEqual([0, 500, 1000, 1500, 2000]);
  });
  it("não passa do valor real entre pontos iguais", () => {
    const d = smoothPath([
      { x: 0, y: 5 },
      { x: 3, y: 5 },
      { x: 6, y: 0 },
    ]);
    expect(d.startsWith("M0.00,5.00C1.00,5.00 2.00,5.00 3.00,5.00")).toBe(true);
  });
});
