import { describe, expect, it } from "vitest";
import {
  mealSlices,
  mergeItems,
  plateSlices,
  wedgeBox,
  wedgePath,
  type PlateEntry,
} from "./day-plate";
import { parseFoodText } from "./food-parser";

const meal = (text: string): PlateEntry => ({
  at: "2026-12-23T17:30:00Z",
  source: "Refeição registrada",
  text,
  foods: parseFoodText(text),
  entryType: "meal",
});
const drink: PlateEntry = {
  at: "2026-12-23T12:15:00Z",
  source: "Bebida",
  text: "Café com leite · 200 ml",
  foods: [],
  direct: {
    kcal: 80,
    protein: 4,
    carbs: 8,
    fat: 3,
    fiber: 0,
    vitC: 0,
    vitA: 0,
    calcium: 0,
    iron: 0,
    potassium: 0,
  },
  amountMl: 200,
  entryType: "beverage",
};

describe("prato do dia", () => {
  it("junta o mesmo alimento e soma igual ao total, com as bebidas", () => {
    const items = mergeItems([
      meal("120 g de arroz branco cozido, 100 g de feijão"),
      meal("80 g de arroz branco cozido"),
      drink,
    ]);
    const rice = items.find((i) => /arroz/i.test(i.name));
    expect(rice).toMatchObject({ qty: 200, times: 2, unit: "g" });
    expect(items.find((i) => i.name === "Café com leite")).toMatchObject({ qty: 200, unit: "ml" });
  });

  it("a volta inteira é a meta; acima dela, é o total", () => {
    const items = mergeItems([drink]);
    expect(plateSlices(items, "kcal", 800).at(-1)?.to).toBeCloseTo(0.1);
    expect(plateSlices(items, "kcal", 40).at(-1)?.to).toBeCloseTo(1);
    expect(plateSlices(items, "fiber", 25)).toEqual([]);
  });

  it("agrupa as fatias finas em uma só, sem perder valor", () => {
    const items = mergeItems([drink]).concat(
      [1, 2, 3].map((k) => ({
        ...mergeItems([drink])[0],
        key: `p${k}`,
        n: { ...drink.direct!, kcal: k },
      })),
    );
    const s = plateSlices(items, "kcal", 100);
    expect(s.map((x) => x.id)).toEqual([items[0].key, "p3", "outros"]);
    expect(s.reduce((a, x) => a + x.value, 0)).toBe(86);
  });

  it("o prato da refeição ocupa só a parte dela na borda do dia", () => {
    const s = mealSlices(mergeItems([drink]), "kcal", 0.25, 800);
    expect(s[0]).toMatchObject({ part: 1, from: 0.25 });
    expect(s[0].to).toBeCloseTo(0.35);
  });

  it("desenha a fatia e o retângulo que a envolve", () => {
    expect(wedgePath(0, 1, 10)).not.toContain("L");
    expect(wedgePath(0, 0.75, 10)).toContain("0 1 1");
    const b = wedgeBox(0, 0.25, 10);
    expect([b.x, b.y, b.w, b.h].map(Math.round)).toEqual([0, -10, 10, 10]);
  });
});
