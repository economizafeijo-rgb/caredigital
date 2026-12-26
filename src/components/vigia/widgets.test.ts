import { expect, it } from "vitest";
import { cleanLayout, moveKey, WIDGETS } from "./widgets";

it("arrumação estragada ou antiga vira uma arrumação válida, com todos os widgets", () => {
  const l = cleanLayout({
    order: ["sono", "inventado", "sono"],
    floats: { agua: { x: 9, y: "a", small: 1 } },
    mini: { peso: "sim", sono: true },
  });
  expect(l.order[0]).toBe("sono");
  expect([...l.order].sort()).toEqual(WIDGETS.map((w) => w.key).sort());
  expect(l.floats).toEqual({ agua: { x: 1, y: 0, small: true } });
  expect(l.mini).toEqual({ sono: true });
});
it("mover troca só a posição do widget arrastado", () => {
  expect(moveKey(["agua", "sono", "peso"], "agua", 2)).toEqual(["sono", "peso", "agua"]);
});

it("a barra de widgets volta a aparecer para quem tinha ficado só com o botão solto", () => {
  expect(cleanLayout({ hidden: true }).closed).toBeUndefined();
  expect(cleanLayout({ closed: true }).closed).toBe(true);
});
