import { describe, expect, it } from "vitest";
import { adherence, dietGuides, diaryText, guideByKey, suggestedGuides, verdictFor } from "./diet-guides";
import { parseFoodText } from "./food-parser";
import { ingredientById } from "./nutrition-catalog";

const used = () => {
  const ids = new Set<string>();
  for (const g of dietGuides) {
    for (const list of Object.values(g.foods)) for (const x of list) ids.add(x.id);
    for (const meal of g.day) for (const [id] of meal.items) ids.add(id);
  }
  return [...ids];
};

describe("guia alimentar", () => {
  it("só usa alimentos que existem no catálogo", () => {
    const all = dietGuides.flatMap((g) => Object.values(g.match).flat()).filter((p) => !p!.includes("*"));
    expect([...used(), ...(all as string[])].filter((id) => !ingredientById.has(id))).toEqual([]);
  });

  it("o texto gravado no diário é reconhecido como o mesmo alimento", () => {
    const wrong = used().flatMap((id) => {
      const found = parseFoodText(diaryText([[id, 150]]));
      return found.length === 1 && found[0]!.id === id && found[0]!.grams === 150
        ? []
        : [`${id} "${ingredientById.get(id)!.name}" -> ${found.map((x) => `${x.id}:${x.grams}`).join(",")}`];
    });
    expect(wrong).toEqual([]);
  });

  it("cada refeição sugerida volta inteira do diário", () => {
    const wrong = dietGuides.flatMap((g) =>
      g.day.flatMap((meal) => {
        const back = parseFoodText(diaryText(meal.items)).map((x) => [x.id, x.grams]);
        return JSON.stringify(back) === JSON.stringify(meal.items) ? [] : [`${g.key} ${meal.name}: ${JSON.stringify(back)}`];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it("classifica pela lista curada antes dos padrões", () => {
    const g = guideByKey.get("diabetes")!;
    expect(verdictFor(g, "feijao")).toBe("prefer");
    expect(verdictFor(g, "refrigerante")).toBe("avoid");
    expect(verdictFor(g, "banana_prata")).toBe("moderate");
    expect(verdictFor(g, "pizza_atum")).toBeNull();
    expect(verdictFor(guideByKey.get("pressao")!, "pizza_atum")).toBe("avoid");
  });

  it("calcula a aderência só com o que o guia conhece", () => {
    const g = guideByKey.get("diabetes")!;
    const a = adherence(g, [
      { id: "feijao", name: "Feijão" },
      { id: "arroz", name: "Arroz" },
      { id: "refrigerante", name: "Refrigerante" },
      { id: "xyz", name: "?" },
    ]);
    expect(a.score).toBe(50);
    expect(a.avoided).toEqual(["Refrigerante"]);
    expect(adherence(g, []).score).toBeNull();
  });

  it("sugere guias pelo cadastro", () => {
    expect(suggestedGuides("emagrecimento", ["Gastrite"])).toEqual(["gastrite", "emagrecimento"]);
  });
});
