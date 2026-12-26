import type { ParsedFood } from "./food-parser";
import { ingredientById } from "./nutrition-catalog";

type MealLike = { at: string; foods: Pick<ParsedFood, "id" | "grams">[] };
type DrinkLike = { id: string; at: string; name: string; ml: number };

/**
 * O suco escrito dentro de uma refeição também é salvo na hidratação, com o mesmo horário.
 * Devolve os ids dessas cópias: contam como líquido, mas os nutrientes já estão na refeição.
 */
export function mealDrinkCopies(meals: MealLike[], drinks: DrinkLike[]): Set<string> {
  const out = new Set<string>();
  for (const meal of meals)
    for (const food of meal.foods) {
      const name = ingredientById.get(food.id)?.name.split(",")[0].trim().toLowerCase();
      if (!name) continue;
      const ml = Math.min(1500, Math.round(food.grams));
      const copy = drinks.find(
        (d) =>
          !out.has(d.id) &&
          d.ml === ml &&
          d.name.trim().toLowerCase() === name &&
          Math.abs(Date.parse(d.at) - Date.parse(meal.at)) <= 60_000,
      );
      if (copy) out.add(copy.id);
    }
  return out;
}
