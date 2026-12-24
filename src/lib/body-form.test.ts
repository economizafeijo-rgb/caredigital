import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js";
import { describe, expect, it } from "vitest";
import {
  buildBody,
  guessSizes,
  nearestMeasure,
  PLACE,
  ringLength,
  shaper,
  stretchOf,
  tapeRing,
} from "./body-form";
import { fatBand, MEASURES } from "./body-metrics";

const tables = { edgeTable, triTable } as unknown as Parameters<typeof buildBody>[1];
describe.each(["male", "female"] as const)("corpo 3D (%s)", (sex) => {
  const form = buildBody(sex, tables, 0.016);
  it("nasce com medidas dentro das faixas aceitas", () => {
    for (const m of MEASURES) {
      expect(form.base[m.key]).toBeGreaterThan(m.min);
      expect(form.base[m.key]).toBeLessThan(m.max);
    }
  });
  it("a fita acompanha a medida registrada", () => {
    for (const [key, cm] of [
      ["waist", 104],
      ["hip", 112],
      ["thigh_r", 62],
      ["arm_l", 36],
    ] as const) {
      const shape = shaper(form, stretchOf(form, { [key]: cm }));
      expect(Math.abs(ringLength(tapeRing(form, shape, key)) * 100 - cm)).toBeLessThan(2.5);
    }
  });
  it("mais peso deixa todas as medidas maiores", () => {
    const thin = guessSizes(form.base, 60, 175);
    const heavy = guessSizes(form.base, 110, 175);
    for (const m of MEASURES) expect(heavy[m.key]).toBeGreaterThan(thin[m.key]);
  });
});
it("o toque escolhe a parte certa, com a direita da pessoa", () => {
  expect(nearestMeasure(-0.22, 1.25, [0.1, 0.9, 0])).toBe("arm_r");
  expect(nearestMeasure(0.1, 0.7, [0, 0, 1])).toBe("thigh_l");
  expect(nearestMeasure(0.05, PLACE.waist.y, [1, 0, 0])).toBe("waist");
});
it("a faixa de gordura muda com o sexo", () => {
  expect(fatBand(26, "male").high).toBe(true);
  expect(fatBand(26, "female")).toMatchObject({ label: "Média", high: false });
});
