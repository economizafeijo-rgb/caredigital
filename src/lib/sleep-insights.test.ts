import { expect, test } from "vitest";
import { sleepMetrics, recommendedRange } from "@/lib/sleep-insights";
test("métricas", () => {
  const logs = [1, 2, 3, 4].map((d) => ({
    sleep_date: `2026-11-0${d}`,
    bed_at: `2026-11-0${d}T04:00:00Z`,
    wake_at: `2026-11-0${d}T10:00:00Z`,
    quality: 3,
  }));
  const m = sleepMetrics(logs, 43)!;
  expect(m.avgHours).toBe(6);
  expect(m.bedtime).toBe("23:00");
  expect(m.wakeTime).toBe("05:00");
  expect(m.idealBedtime).toBe("20:45");
  expect(m.caffeineCutoff).toBe("14:45");
  expect(recommendedRange(70).max).toBe(8);
});

describe("classifySleep (NSF 2015 / AASM)", async () => {
  const { classifySleep } = await import("./sleep-insights");
  it("adulto: 7 a 9 h ideal, 6 a 7 e 9 a 10 aceitáveis, fora disso não recomendado", () => {
    expect(classifySleep(8, 30).key).toBe("ideal");
    expect(classifySleep(7, 30).key).toBe("ideal");
    expect(classifySleep(6.5, 30).key).toBe("aceitavel-curto");
    expect(classifySleep(9.5, 30).key).toBe("aceitavel-longo");
    expect(classifySleep(5, 30).key).toBe("insuficiente");
    expect(classifySleep(11, 30).key).toBe("excessivo");
  });
  it("idoso: 7 a 8 h; criança de 8 anos: 9 a 11 h", () => {
    expect(classifySleep(8, 70).key).toBe("ideal");
    expect(classifySleep(9, 70).key).toBe("aceitavel-longo");
    expect(classifySleep(8, 8).key).toBe("aceitavel-curto");
    expect(classifySleep(10, 8).key).toBe("ideal");
  });
});
