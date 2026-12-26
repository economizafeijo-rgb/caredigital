import { describe, expect, it } from "vitest";
import { detectDrink, onlyDrink } from "./drink-detect";
import { searchFoods } from "./food-search";

const read = (q: string) =>
  detectDrink(
    q,
    searchFoods(q)
      .items.filter((i) => !onlyDrink(i.text))
      .map((i) => i.label),
  );

describe("bebida digitada na busca de alimentos", () => {
  it.each([
    "coca",
    "coca cola",
    "suco",
    "caf",
    "café com leite",
    "leite",
    "agua",
    "cerveja",
    "vinho",
    "guarana",
    "caldo de cana",
    "whey",
  ])("%s é bebida", (q) => {
    expect(read(q).isDrink).toBe(true);
    expect(read(q).cards.length).toBeGreaterThan(0);
  });
  it.each([
    "laranja",
    "coco",
    "uva",
    "sopa",
    "iogurte",
    "arroz",
    "calab",
    "leite cond",
    "cocada",
    "chocolate",
    "arroz e suco",
    "copo",
    "x",
  ])("%s continua sendo alimento", (q) => expect(read(q).isDrink).toBe(false));
  it("usa a quantidade digitada", () => {
    expect(read("suco de laranja 300 ml").cards[0]).toMatchObject({ ml: 300, kind: "suco" });
    expect(read("copo de suco").isDrink).toBe(true);
  });
});
