import { beforeEach, describe, expect, it, vi } from "vitest";
import { foodMeals, mealCups, mergeItems, type PlateEntry } from "./day-plate";
import { parseFoodText } from "./food-parser";
import { mealDrinkLinks } from "./meal-drink-copy";
import { drinkChanges, saveDrink } from "./meal-drink-sync";

const rpc = vi.hoisted(() => vi.fn(async () => ({ error: null })));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
beforeEach(() => rpc.mockClear());

const at = (h: string) => new Date(`2026-12-25T${h}:00-05:00`).toISOString();
const meal = (h: string, text: string): PlateEntry => ({
  at: at(h),
  text,
  source: "Refeição registrada",
  foods: parseFoodText(text),
  entryType: "meal",
  entryId: `m${h}`,
  kind: "almoco",
});
const water = (h: string, ml = 300): PlateEntry => ({
  at: at(h),
  text: `Água · ${ml} ml`,
  source: "Bebida",
  foods: [],
  entryType: "beverage",
  entryId: `w${h}`,
  amountMl: ml,
  kind: "agua",
  water: true,
});
const drink = (h: string, name: string, ml: number, kind: string): PlateEntry => ({
  ...water(h, ml),
  text: `${name} · ${ml} ml`,
  foods: parseFoodText(name, ml),
  entryId: `d${h}`,
  kind,
  water: undefined,
});

describe("bebida no prato", () => {
  it("a água tomada junto aparece na refeição; a avulsa, não", () => {
    const meals = foodMeals([meal("12:00", "120 g de arroz")], [water("12:01"), water("15:00")]);
    expect(meals).toHaveLength(1);
    expect(mealCups(meals[0].entries).map((c) => [c.item.name, c.item.qty])).toEqual([
      ["Água", 300],
    ]);
  });
  it("bebida sem caloria e suco escrito na refeição também vão para o copo", () => {
    const list = [
      meal("12:00", "120 g de arroz, suco de laranja 200 ml"),
      drink("12:02", "Chá de espinheira-santa", 150, "cha"),
    ];
    const [m] = foodMeals(list);
    expect(mealCups(m.entries)).toHaveLength(2);
    expect(mergeItems(m.entries).filter((i) => !i.drink)).toHaveLength(1);
  });
  it("água avulsa não entra no cartão de bebidas", () => {
    const meals = foodMeals([drink("09:00", "Suco de laranja", 200, "suco")], [water("08:00")]);
    expect(meals.map((m) => [m.title, m.entries.length])).toEqual([["Bebida", 1]]);
  });
});

describe("edição chega à hidratação", () => {
  const before = parseFoodText("120 g de arroz, suco de laranja 200 ml");
  const juice = before[1];
  const links = [
    ...mealDrinkLinks(
      [{ at: at("12:00"), foods: before }],
      [{ id: "h1", at: at("12:00"), name: juice.name.split(",")[0], ml: 200 }],
    ).values(),
  ];
  it("liga a cópia à refeição e leva quantidade, saída e entrada", () => {
    expect(links).toHaveLength(1);
    expect(drinkChanges(links, before, before, false)).toEqual([]);
    expect(
      drinkChanges(links, before, [{ ...juice, grams: 300 }], false).map((c) => c.type),
    ).toEqual(["update"]);
    expect(drinkChanges(links, before, [before[0]], false)).toEqual([{ type: "delete", id: "h1" }]);
    expect(drinkChanges([], [before[0]], before, false).map((c) => c.type)).toEqual(["add"]);
    expect(drinkChanges(links, before, before, true)).toHaveLength(1);
  });
  it("não recria a bebida que a pessoa apagou na hidratação", () => {
    expect(drinkChanges([], before, before, false)).toEqual([]);
  });
  it("trocar água por suco registra a nova antes de tirar a antiga", async () => {
    const was = { id: "w1", kind: "agua", water: true };
    await saveDrink("p", was, { name: "Água", kind: "agua", ml: 250, at: at("12:00") });
    await saveDrink("p", was, { name: "Suco", kind: "suco", ml: 250, at: at("12:00") });
    const calls = rpc.mock.calls as unknown as [string, { p_entry_type?: string }][];
    expect(calls.map(([fn, a]) => [fn, a.p_entry_type])).toEqual([
      ["care_update_intake_entry", "water"],
      ["care_log_unscheduled_intake", undefined],
      ["care_delete_intake_entry", "water"],
    ]);
  });
});
