import { shortFood, type PlateSlice } from "./day-plate";
import { nutrientsFor } from "./food-parser";
import {
  ingredientById,
  mealSlots,
  menuForDay,
  recipeTotals,
  type Goal,
  type Ingredient,
  type MealTime,
  type Recipe,
} from "./nutrition-catalog";
import { foodIsLiquid } from "./portion-units";

export const WEEK = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"] as const;
/** Trocas feitas pela pessoa: "dia-refeição" → receita. */
export type MenuSwaps = Record<string, string>;
export type MenuMeal = { slot: MealTime; label: string; recipe: Recipe | null };
/** Ordem em que as refeições acontecem no dia. */
const ORDER: MealTime[] = ["cafe", "almoco", "lanche", "jantar"];
export const swapKey = (day: number, slot: MealTime) => `${day}-${slot}`;

/** Semana inteira: a sugestão rotativa com as trocas da pessoa por cima. */
export function weekMenu(
  options: Recipe[],
  goal: Goal,
  rotation: number,
  swaps: MenuSwaps,
): MenuMeal[][] {
  const byId = new Map(options.map((r) => [r.id, r]));
  return WEEK.map((_, day) => {
    const base = new Map(
      menuForDay(day, options, rotation, goal).map((m) => [m.slot.id as MealTime, m.recipe]),
    );
    return ORDER.map((slot) => ({
      slot,
      label: mealSlots.find((s) => s.id === slot)!.label,
      // Uma troca que deixou de servir (restrição nova) volta para a sugestão.
      recipe: byId.get(swaps[swapKey(day, slot)] ?? "") ?? base.get(slot) ?? null,
    }));
  });
}

/** A próxima receita possível para a mesma refeição, dando a volta no fim da lista. */
export function nextOption(options: Recipe[], slot: MealTime, current: string | undefined) {
  const list = options.filter((r) => r.slot === slot);
  if (list.length < 2) return null;
  return list[(list.findIndex((r) => r.id === current) + 1) % list.length];
}

export type MenuTotals = { kcal: number; protein: number; carbs: number; fat: number };
export const menuTotals = (meals: MenuMeal[]): MenuTotals =>
  meals.reduce(
    (a, m) => {
      if (!m.recipe) return a;
      const t = recipeTotals(m.recipe);
      return {
        kcal: a.kcal + t.kcal,
        protein: a.protein + t.protein,
        carbs: a.carbs + t.carbs,
        fat: a.fat + t.fat,
      };
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );

export type ShoppingItem = { food: Ingredient; amount: number; times: number };
/** Soma de cada ingrediente da semana, já multiplicada pelo número de pessoas. */
export function shoppingList(week: MenuMeal[][], people = 1): ShoppingItem[] {
  const out = new Map<string, ShoppingItem>();
  for (const meal of week.flat())
    for (const [id, grams] of meal.recipe?.ingredients ?? []) {
      const food = ingredientById.get(id);
      if (!food) continue;
      const had = out.get(id) ?? { food, amount: 0, times: 0 };
      out.set(id, { food, amount: had.amount + grams * people, times: had.times + 1 });
    }
  return [...out.values()].sort((a, b) => a.food.name.localeCompare(b.food.name, "pt-BR"));
}

/** Prato com cada alimento do tamanho do peso dele. Bebidas ficam fora do prato. */
export function foodSlices(items: { food: Ingredient; grams: number }[]): PlateSlice[] {
  const list = items.filter((x) => !foodIsLiquid(x.food)).sort((a, b) => b.grams - a.grams);
  const total = list.reduce((a, x) => a + x.grams, 0) || 1;
  let at = 0;
  return list.map(({ food, grams }) => {
    const from = at;
    at += grams / total;
    return {
      id: food.id,
      items: [
        {
          key: food.id,
          name: shortFood(food.name),
          qty: grams,
          unit: "g",
          n: nutrientsFor(food, grams),
          times: 1,
        },
      ],
      parts: [grams],
      value: grams,
      from,
      to: at,
    };
  });
}
export const recipeSlices = (recipe: Recipe) =>
  foodSlices(
    recipe.ingredients.flatMap(([id, grams]) => {
      const food = ingredientById.get(id);
      return food ? [{ food, grams }] : [];
    }),
  );
