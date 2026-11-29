import { describe, expect, it } from "vitest";
import {
  DRUGS,
  SUPPLEMENTS,
  findCompound,
  levelAt,
  milestones,
  singleDose,
  stageOf,
} from "./drug-kinetics";

describe("drug-kinetics", () => {
  it("o pico de uma dose é 100% no tempo do pico", () => {
    for (const x of [...DRUGS, ...SUPPLEMENTS]) {
      expect(singleDose(x, x.tmaxH), x.key).toBeGreaterThan(0.97);
      expect(singleDose(x, x.tmaxH), x.key).toBeLessThan(1.03);
      expect(singleDose(x, 0), x.key).toBe(0);
    }
  });
  it("reconhece nomes comerciais", () => {
    expect(findCompound("Novalgina 1 g", "medicamento")?.key).toBe("dipirona");
    expect(findCompound("Tylenol", "medicamento")?.key).toBe("paracetamol");
    expect(findCompound("Vitamina D3 2000 UI", "suplemento")?.key).toBe("vitamina_d");
    expect(findCompound("whey protein", "suplemento")?.key).toBe("whey");
  });
  it("a dipirona sai do sangue depois do fim do efeito", () => {
    const d = findCompound("dipirona", "medicamento")!;
    const m = milestones(d);
    expect(m.effectEndH).toBe(4);
    expect(m.clearH).toBeGreaterThan(m.effectEndH);
  });
  it("doses somam e a fase muda com o tempo", () => {
    const d = findCompound("paracetamol", "medicamento")!;
    const t0 = Date.parse("2026-11-29T08:00:00-05:00");
    const h = 3_600_000;
    expect(levelAt(d, [{ at: t0 }], t0 + 0.75 * h).conc).toBeGreaterThan(0.97);
    expect(levelAt(d, [{ at: t0 }, { at: t0 }], t0 + 0.75 * h).conc).toBeGreaterThan(1.9);
    expect(stageOf(d, [{ at: t0 }], t0 + 0.1 * h).tone).toBe("rise");
    expect(stageOf(d, [{ at: t0 }], t0 + 20 * h).tone).toBe("done");
  });
});
