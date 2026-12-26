import { describe, expect, it } from "vitest";
import { tagsFor } from "./exposure-tags";
import { mealMakeup, makeupOf, nameMakeup } from "./food-makeup";
import { computeLimits } from "./health-limits";
import { detectLactose } from "./intake-detect";
import { parseFoodText } from "./food-parser";

const of = (text: string) => mealMakeup(parseFoodText(text));
const part = (text: string, id: string) => of(text).parts.find((p) => p.id === id)!.value;

describe("do que o alimento é feito", () => {
  it("uma fatia de bolo tem açúcar, sal, gordura, amido, glúten e leite", () => {
    const m = of("1 fatia de bolo");
    for (const p of m.parts) expect(p.value, p.label).toBeGreaterThan(0.1);
    expect(m.allergens.map((a) => a.id)).toEqual(["gluten", "leite", "ovo"]);
    expect(m.glutenLevel).toBe("sim");
  });
  it("bolo confeitado tem mais açúcar que o simples", () => {
    expect(part("100 g de bolo confeitado", "sugar")).toBeGreaterThan(
      part("100 g de bolo simples", "sugar"),
    );
  });
  it("não acusa glúten nem leite onde não há", () => {
    for (const t of ["arroz", "feijão", "tapioca", "couve", "farinha de mandioca", "banana"])
      expect(of(`100 g de ${t}`).allergens, t).toEqual([]);
    expect(nameMakeup("Bife frito no óleo de soja")).toEqual([]);
    expect(nameMakeup("Bolo sem glúten")).not.toContain("gluten");
  });
  it("avisa quando só o rótulo confirma", () => {
    expect(of("30 g de aveia").glutenLevel).toBe("pode");
    const unknown = { id: "meu-2", name: "Receita da tia", grams: 100, nutrients: { fat: 1 } };
    expect(makeupOf(unknown).glutenLevel).toBe("pode");
  });
  it("diz de qual alimento veio", () => {
    const gluten = of("50 g de pão francês, 100 g de arroz").parts.find((p) => p.id === "gluten")!;
    expect(gluten.from.map((f) => f.name)).toEqual(["Pão francês"]);
  });
  it("estima alimento criado pela pessoa, fora do catálogo", () => {
    const m = makeupOf({
      id: "meu-1",
      name: "Bolo da vovó",
      grams: 100,
      nutrients: { fat: 10, carbs: 50, fiber: 1 },
    });
    expect(m.sugar).toBeGreaterThan(10);
    expect(m.gluten).toBeGreaterThan(1);
  });
  it("liga o glúten escondido aos sintomas e a lactose do café com leite em pó fica real", () => {
    expect(tagsFor("Esfirra de carne", "alimento")).toContain("g:gluten");
    expect(detectLactose("Café com leite em pó", 200)!.g).toBeLessThan(12);
  });
  it("reconhece a condição do perfil gravada em minúsculas", () => {
    const p = { birth_date: null, sex: null, weight_kg: null, height_cm: null };
    expect(
      computeLimits({ ...p, health_conditions: ["intolerância à lactose"] }).lactoseIntolerant,
    ).toBe(true);
  });
});
