import { describe, expect, it } from "vitest";
import { explicit } from "@/components/vigia/PlateBuilder";
import { addedText, goalTargets, parseFoodText, sumNutrients } from "./food-parser";
import { foodLoad } from "./nutrition-risk";

describe("parseFoodText", () => {
  it("reconhece alimentos, gramas e unidades", () => {
    const foods = parseFoodText("150 g de arroz, feijão e 2 ovos");
    expect(foods.map((f) => [f.id, f.grams])).toEqual([
      ["arroz", 150],
      ["feijao", 100],
      ["ovo", 100],
    ]);
    const total = sumNutrients(foods.map((f) => f.nutrients));
    expect(total.kcal).toBeGreaterThan(300);
    expect(total.protein).toBeGreaterThan(15);
  });
  it("usa o volume informado em bebidas", () => {
    expect(parseFoodText("Leite", 300)[0].grams).toBe(300);
  });
  it("ignora texto sem alimento conhecido", () => {
    expect(parseFoodText("xyz")).toEqual([]);
  });
  it("ajusta metas ao objetivo", () => {
    expect(goalTargets("hipertrofia", 80).protein).toBeGreaterThan(
      goalTargets("equilibrio", 80).protein,
    );
  });

  it("bebida com açúcar mantém o volume no líquido e soma o açúcar", () => {
    const list = parseFoodText("limonada com açúcar", 700);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: "limonada",
      name: "Limonada com açúcar",
      grams: 700,
      added: [{ id: "acucar", grams: 35, estimated: true }],
    });
    const pure = parseFoodText("limonada sem açúcar", 700)[0];
    expect(list[0].nutrients.kcal - pure.nutrients.kcal).toBeCloseTo(35 * 3.87, 0);
  });
  it("colheres de sopa e de chá de açúcar são reconhecidas", () => {
    expect(parseFoodText("2 colheres de sopa de açúcar")[0]).toMatchObject({
      id: "acucar",
      grams: 24,
    });
    expect(
      parseFoodText("café coado, 2 colheres de chá de açúcar", 100).map((f) => [
        f.name,
        f.grams,
        f.added?.[0].grams,
      ]),
    ).toEqual([["Café coado com açúcar", 100, 10]]);
  });
  it("limonada sem informação presume açúcar (estimativa); 'sem açúcar' não soma", () => {
    const plain = parseFoodText("Limonada", 700);
    expect(plain).toHaveLength(1);
    expect(plain[0].added).toEqual([{ id: "acucar", grams: 35, estimated: true }]);
    expect(parseFoodText("limonada sem açúcar", 700)[0].added).toBeUndefined();
    expect(
      parseFoodText("limonada com 2 colheres de sopa de açúcar", 700).map((f) => [
        f.grams,
        f.added?.[0].grams,
      ]),
    ).toEqual([[700, 24]]);
    expect(parseFoodText("água com limão", 300).map((f) => f.id)).toEqual(["limao"]);
  });
});

describe("açúcar, mel e sal fazem parte do alimento", () => {
  const read = (text: string, ml?: number) =>
    parseFoodText(text, ml).map((f) => [f.name.split(",")[0], f.grams, addedText(f.added).join()]);
  it("não viram outro item na lista", () => {
    expect(read("Café coado sem açúcar 100 ml, Açúcar refinado 10 g")).toEqual([
      ["Café coado com açúcar", 100, "10 g de açúcar"],
    ]);
    expect(read("café com leite, 1 colher (chá) de açúcar", 200)).toEqual([
      ["Café com leite com açúcar", 200, "5 g de açúcar"],
    ]);
    expect(read("morango, 1 colher de açúcar")).toEqual([
      ["Morango com açúcar", 120, "5 g de açúcar"],
    ]);
    expect(read("pão com manteiga e mel").map((f) => f[0])).toEqual([
      "Pão francês com mel",
      "Manteiga com sal",
    ]);
  });
  it("suco natural é um item só e não separa o açúcar da fruta", () => {
    for (const t of [
      "suco natural de laranja",
      "suco de laranja com açúcar da fruta",
      "suco de laranja, sem açúcar",
      "suco de laranja com cenoura e beterraba",
    ]) {
      const list = parseFoodText(t, 300);
      expect(list, t).toHaveLength(1);
      expect(list[0].id, t).toBe("suco_laranja");
      expect(list[0].added, t).toBeUndefined();
      // O açúcar da própria fruta entra na conta do suco.
      expect(foodLoad(list).sugarG, t).toBeGreaterThan(20);
    }
    expect(parseFoodText("suco natural", 300)[0].name).toMatch(/^Suco natural de fruta/);
  });
  it("o sal soma sódio só quando a tabela ainda não tem o tempero", () => {
    expect(foodLoad(parseFoodText("tomate com 2 g de sal")).sodiumMg).toBeGreaterThan(770);
    expect(read("arroz com sal")).toEqual([["Arroz branco cozido", 120, ""]]);
    expect(parseFoodText("biscoito água e sal")[0].added).toBeUndefined();
  });
  it("a quantidade continua escrita quando o prato é editado", () => {
    const [cup] = parseFoodText("café com 2 colheres de açúcar", 100);
    const text = explicit(cup, 200)!;
    expect(parseFoodText(text)[0]).toMatchObject({ id: "cafe", grams: 200 });
    expect(addedText(parseFoodText(text)[0].added)).toEqual(["10 g de açúcar"]);
    const [egg] = parseFoodText("2 ovos cozidos com uma pitada de sal");
    expect(addedText(parseFoodText(explicit(egg, 50)!)[0].added)).toEqual(["0,5 g de sal"]);
  });
  it("reconhece panetone e chocotone, mesmo com a grafia trocada", () => {
    for (const t of ["panetone", "penetone", "panettone", "1 fatia de Panetone"])
      expect(parseFoodText(t)[0], t).toMatchObject({ id: "panetone", grams: 80 });
    expect(parseFoodText("panetone de chocolate")[0].id).toBe("chocotone");
  });
});
