import { describe, expect, it } from "vitest";
import { parseFoodText } from "./food-parser";
import { mealDrinkCopies } from "./meal-drink-copy";
import {
  NUTRIENTS,
  foodUses,
  nutrientById,
  nutrientState,
  nutrientTotal,
  richFoods,
} from "./nutrient-day";
import { nutrientRow, nutrientRowIds } from "./nutrient-table";
import { ingredientById } from "./nutrition-catalog";

const at = "2026-12-25T17:00:00.000Z";
const meal = (text: string) => ({ at, text, source: "", foods: parseFoodText(text) });

describe("nutrientes do dia", () => {
  it("separa cada vitamina, mineral e macronutriente, sem repetir", () => {
    expect(new Set(NUTRIENTS.map((n) => n.id)).size).toBe(NUTRIENTS.length);
    expect(NUTRIENTS.filter((n) => n.group === "vitamina").map((n) => n.id)).toEqual(
      "A D E K C B1 B2 B3 B5 B6 B9 B12".split(" "),
    );
    expect(NUTRIENTS.filter((n) => n.group === "mineral")).toHaveLength(10);
  });

  it("só tem alimentos do catálogo e valores plausíveis", () => {
    for (const id of nutrientRowIds()) {
      expect(ingredientById.has(id), id).toBe(true);
      const r = nutrientRow(id)!;
      for (const [k, v] of Object.entries(r))
        expect(v >= 0 && Number.isFinite(v), id + k).toBe(true);
      const total = ingredientById.get(id)!.fat;
      if (r.sat !== undefined && total) expect(r.sat, id).toBeLessThanOrEqual(total * 1.35 + 1.5);
    }
  });

  it("soma o dia e diz de onde veio", () => {
    const uses = foodUses([meal("100 g de sardinha"), meal("2 ovos")]);
    const b12 = nutrientTotal(uses, "B12");
    expect(b12.value).toBeGreaterThan(9);
    expect(b12.sources[0].use.id).toBe("sardinha");
    expect(nutrientState(nutrientById.get("B12")!, b12.value, 2.4)).toBe("ok");
  });

  it("não trata falta de dado como zero", () => {
    const uses = foodUses([meal("100 g de granola"), meal("100 g de banana prata")]);
    const c = nutrientTotal(uses, "C");
    expect(c.value).toBeCloseTo(21.6, 1);
    const t = nutrientTotal(foodUses([meal("100 g de pão de queijo")]), "B12");
    expect(t.value).toBeNull();
    expect(t.missing).toHaveLength(1);
  });

  it("avisa quando passa do limite ou do máximo", () => {
    expect(nutrientState(nutrientById.get("sodium")!, 2600, 2000)).toBe("acima");
    expect(nutrientState(nutrientById.get("selenio")!, 700, 60)).toBe("acima");
    expect(nutrientState(nutrientById.get("C")!, 300, 100)).toBe("ok");
  });

  it("sugere boas fontes, menos para o que tem limite", () => {
    expect(richFoods("C")[0].name).toBe("Acerola");
    expect(richFoods("sat")).toEqual([]);
  });
});

describe("bebida escrita na refeição", () => {
  const foods = parseFoodText("arroz e suco de laranja 300 ml");
  const name = ingredientById.get("suco_laranja")!.name;
  it("conta uma vez só", () => {
    const drinks = [
      { id: "a", at, name, ml: 300 },
      { id: "b", at: "2026-12-25T19:00:00.000Z", name, ml: 300 },
      { id: "c", at, name: "Água", ml: 300 },
    ];
    expect([...mealDrinkCopies([{ at, foods }], drinks)]).toEqual(["a"]);
  });
});
