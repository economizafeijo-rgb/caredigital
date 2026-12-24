import { describe, expect, it } from "vitest";
import { foodDetail, matchesFood, showcaseRank } from "./food-groups";
import { foodPhoto } from "./food-photo";
import { ingredients, recipeFits, recipes } from "./nutrition-catalog";
import { menuTotals, nextOption, recipeSlices, shoppingList, swapKey, weekMenu } from "./week-menu";
import { portionUnits, startAmount, clampPortion } from "./portion-units";

const options = recipes.filter((r) => recipeFits(r, "equilibrio", false, []));

describe("cardápio da semana", () => {
  const week = weekMenu(options, "equilibrio", 0, {});
  it("tem 7 dias com as 4 refeições na ordem do dia", () => {
    expect(week).toHaveLength(7);
    for (const day of week) {
      expect(day.map((m) => m.slot)).toEqual(["cafe", "almoco", "lanche", "jantar"]);
      for (const m of day) expect(m.recipe?.slot).toBe(m.slot);
    }
  });
  it("aplica só a troca pedida e ignora receita que não serve mais", () => {
    const next = nextOption(options, "almoco", week[2][1].recipe?.id)!;
    const swaps = { [swapKey(2, "almoco")]: next.id };
    const changed = weekMenu(options, "equilibrio", 0, swaps);
    expect(changed[2][1].recipe?.id).toBe(next.id);
    expect(changed[2][0]).toEqual(week[2][0]);
    expect(changed[3]).toEqual(week[3]);
    const without = options.filter((r) => r.id !== next.id);
    expect(weekMenu(without, "equilibrio", 0, swaps)[2][1].recipe?.id).not.toBe(next.id);
  });
  it("passa por todas as opções e volta à primeira", () => {
    const lunch = options.filter((r) => r.slot === "almoco");
    let id = lunch[0].id;
    const seen = new Set<string>();
    for (let i = 0; i < lunch.length; i++) {
      id = nextOption(options, "almoco", id)!.id;
      seen.add(id);
    }
    expect(seen.size).toBe(lunch.length);
    expect(id).toBe(lunch[0].id);
  });
  it("a lista de compras soma exatamente o que o cardápio usa", () => {
    const used = week
      .flat()
      .flatMap((m) => m.recipe?.ingredients ?? [])
      .reduce((a, [, g]) => a + g, 0);
    const sum = (p: number) => shoppingList(week, p).reduce((a, i) => a + i.amount, 0);
    expect(sum(1)).toBe(used);
    expect(sum(3)).toBe(used * 3);
  });
  it("soma as calorias do dia", () => {
    expect(menuTotals(week[0]).kcal).toBeGreaterThan(500);
    expect(menuTotals([]).kcal).toBe(0);
  });
  it("o prato fecha a volta e deixa bebidas de fora", () => {
    for (const r of recipes) expect(recipeSlices(r).at(-1)!.to).toBeCloseTo(1);
    const juice = recipes.find((r) => r.id === "suco_ovo_cuscuz")!;
    expect(recipeSlices(juice).map((s) => s.id)).not.toContain("suco_maracuja");
  });
});

describe("medidas da porção", () => {
  it("bebida em ml, comida em g", () => {
    expect(portionUnits({ id: "suco_maracuja", group: "bebidas" }).at(-1)!.label).toBe(
      "Mililitros",
    );
    expect(portionUnits({ id: "arroz", group: "cereais" }).at(-1)!.label).toBe("Gramas");
    expect(startAmount({ id: "suco_maracuja", group: "bebidas" })).toBe(200);
  });
  it("nunca sai do intervalo aceito no registro", () => {
    expect(clampPortion(0)).toBe(1);
    expect(clampPortion(9999)).toBe(2000);
    expect(clampPortion(Number.NaN)).toBe(1);
  });
});

describe("vitrine da biblioteca", () => {
  it("separa nomes iguais pelo detalhe e não repete a mesma foto na frente", () => {
    expect(foodDetail("Arroz branco cozido, sem sal")).toBe("sem sal");
    expect(foodDetail("Bacuri (polpa)")).toBe("polpa");
    const rank = showcaseRank(ingredients);
    const front = ingredients.filter((f) => rank.get(f.id) === 0).map((f) => foodPhoto(f.name));
    expect(new Set(front).size).toBe(front.length);
  });
  it("busca sem acento e em qualquer ordem", () => {
    expect(matchesFood("Suco natural de laranja", "laranja suco")).toBe(true);
    expect(matchesFood("Açaí", "acai")).toBe(true);
    expect(matchesFood("Arroz", "feijão")).toBe(false);
  });
});
