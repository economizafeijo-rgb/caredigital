import { describe, expect, it } from "vitest";
import { splitNumber } from "./CountText";

describe("splitNumber", () => {
  it("lê milhar e decimal do português", () => {
    expect(splitNumber("1.263 kcal")).toEqual({
      before: "",
      value: 1263,
      decimals: 0,
      after: " kcal",
    });
    expect(splitNumber("16,4 mil kcal")).toMatchObject({ value: 16.4, decimals: 1 });
  });
  it("não anima horas, datas, frações nem texto", () => {
    for (const t of ["8h00", "11/12", "0 de 13", "08:30", "Sem registro", "—"])
      expect(splitNumber(t)).toBeNull();
  });
});
