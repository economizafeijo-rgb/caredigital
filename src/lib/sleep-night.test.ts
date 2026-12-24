import { expect, it } from "vitest";
import { nightParts, sameClock, usualClock } from "./sleep-night";

it("o costume junta horários antes e depois da meia-noite", () => {
  // 23:30, 00:00 e 00:30 no Acre (UTC−5)
  const usual = usualClock([
    "2026-12-20T04:30:00Z",
    "2026-12-21T05:00:00Z",
    "2026-12-22T05:30:00Z",
  ]);
  expect(sameClock("2026-12-23T05:05:00Z", usual)).toBe("no horário de costume");
  expect(sameClock("2026-12-23T04:20:00Z", usual)).toBe("40 min mais cedo que o costume");
  expect(sameClock("2026-12-23T06:30:00Z", usual)).toBe("1h30 mais tarde que o costume");
  expect(usualClock(["2026-12-20T04:30:00Z"])).toBeNull();
});
it("as partes somam a nota da noite", () => {
  const p = nightParts({ quality: 4, awakenings: 1 }, 6, 1, 8);
  expect(p.map((x) => x.got)).toEqual([45, 24, 4]);
});
