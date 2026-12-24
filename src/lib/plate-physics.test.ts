import { describe, expect, it } from "vitest";
import { place, radii, settle, step, WELL } from "./plate-physics";

const sizes = (n: number, part = 1 / n) =>
  Array.from({ length: n }, (_, i) => ({ id: `f${i}`, part }));

describe("física do prato", () => {
  it.each([1, 2, 3, 5, 8])("%i porções cabem no prato sem se sobrepor", (n) => {
    const list = place(sizes(n), []);
    settle(list);
    for (const p of list) expect(Math.hypot(p.x, p.y) + p.r).toBeLessThanOrEqual(WELL + 1);
    for (const a of list)
      for (const b of list)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r - 1.5);
  });
  it("quem soma mais aparece maior", () => {
    const [big, small] = radii([0.4, 0.1]);
    expect(big).toBeGreaterThan(small * 1.5);
  });
  it("a porção segurada segue o dedo e empurra a vizinha; solta, tudo para", () => {
    const list = place(sizes(2, 0.12), []);
    settle(list);
    const other = { ...list[1] };
    for (let i = 0; i < 40; i++) step(list, 0.016, { held: { id: "f0", x: other.x, y: other.y } });
    expect(Math.hypot(list[0].x - other.x, list[0].y - other.y)).toBeLessThan(6);
    expect(Math.hypot(list[1].x - other.x, list[1].y - other.y)).toBeGreaterThan(10);
    let moving = true;
    for (let i = 0; i < 900 && moving; i++) moving = step(list, 0.016);
    expect(moving).toBe(false);
  });
  it("trocar de nutriente muda o tamanho sem tirar a porção do lugar", () => {
    const list = place(sizes(3), []);
    settle(list);
    const next = place(
      [
        { id: "f0", part: 0.6 },
        { id: "f1", part: 0.05 },
        { id: "f2", part: 0.3 },
      ],
      list,
    );
    expect([next[1].x, next[1].y]).toEqual([list[1].x, list[1].y]);
    expect(next[1].r).toBeLessThan(list[1].r);
    expect(next[0].r).toBeGreaterThan(next[2].r);
  });
});
