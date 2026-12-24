import { expect, it } from "vitest";
import { healthierSwaps } from "./food-health";
import { ingredients } from "./nutrition-catalog";

const swaps = (id: string) =>
  healthierSwaps(ingredients.find((f) => f.id === id)!).map((f) => f.id);
it("doce troca por fruta, e não por frango ou peixe", () => {
  expect(swaps("brigadeiro")).toEqual(["salada_frutas", "banana_prata"]);
  expect(swaps("pave_biscoito")).toEqual(["salada_frutas", "banana_prata"]);
  expect(swaps("conserva_carne")).toEqual(["carne_moida", "sardinha"]);
});
