import { describe, expect, it } from "vitest";
import { caffeineHalfLife } from "./health-limits";

describe("meia-vida da cafeína pelo perfil", () => {
  it("padrão 5 h; fumo encurta; anticoncepcional alonga; gestação alonga", () => {
    expect(caffeineHalfLife(new Set(), 30).h).toBe(5);
    expect(caffeineHalfLife(new Set(["Fumante"]), 30).h).toBe(3.5);
    expect(caffeineHalfLife(new Set(["Anticoncepcional hormonal"]), 30).h).toBe(7.5);
    expect(caffeineHalfLife(new Set(["Gestante ou amamentando"]), 30).h).toBe(10);
  });
});
