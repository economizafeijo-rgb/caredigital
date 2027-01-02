import { describe, expect, it } from "vitest";
import { mealMakeup } from "./food-makeup";
import { foodsText, parseFoodText } from "./food-parser";
import { ingredientById } from "./nutrition-catalog";

const part = (text: string, id: "salt" | "sugar") =>
  mealMakeup(parseFoodText(text)).parts.find((p) => p.id === id)!.value;

describe("refeição editada volta igual", () => {
  it("todo alimento da tabela é lido de novo como ele mesmo", () => {
    const wrong: string[] = [];
    for (const item of ingredientById.values()) {
      if (/^acucar|^mel$/.test(item.id)) continue;
      const text = foodsText([{ id: item.id, name: item.name, grams: 130 }]);
      const back = parseFoodText(text);
      if (back.length !== 1 || back[0].id !== item.id || back[0].grams !== 130)
        wrong.push(`${item.id}: ${text} → ${back.map((b) => `${b.id} ${b.grams}`)}`);
    }
    expect(wrong).toEqual([]);
  });
  it("mantém o açúcar e o sal colocados, sem trocar pela medida do alimento", () => {
    const first = parseFoodText(
      "1 pão francês com manteiga, café com leite 200 ml com açúcar 20 g, tapioca com sal",
    );
    const back = parseFoodText(foodsText(first));
    expect(back.map((f) => [f.id, f.grams, f.added?.map((a) => a.grams)])).toEqual(
      first.map((f) => [f.id, f.grams, f.added?.map((a) => a.grams)]),
    );
  });
  it("manteiga com sal não é sal puro", () => {
    expect(part("Manteiga com sal 10 g", "salt")).toBeLessThan(0.5);
    expect(part("pão francês 50 g, 20 g de manteiga com sal", "salt")).toBeLessThan(2);
  });
  it("corrige o que já foi salvo com a medida no lugar errado", () => {
    expect(part("Café com leite com açúcar 200 ml", "sugar")).toBeLessThan(15);
    expect(parseFoodText("Café com leite com açúcar 200 ml")[0].grams).toBe(200);
    expect(parseFoodText("Tapioca pronta com sal 80 g")[0].grams).toBe(80);
    expect(part("Tapioca pronta com sal 80 g", "salt")).toBeLessThan(2);
  });
});
