import { shortFood } from "./day-plate";
import { foodPhoto } from "./food-photo";
import type { Ingredient } from "./nutrition-catalog";

export const foodGroups: { key: Ingredient["group"]; label: string }[] = [
  { key: "frutas", label: "Frutas" },
  { key: "cereais", label: "Grãos e raízes" },
  { key: "proteinas", label: "Proteínas" },
  { key: "legumes", label: "Legumes e verduras" },
  { key: "bebidas", label: "Bebidas" },
];
export const searchable = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
/** Todas as palavras da busca precisam aparecer, em qualquer ordem. */
export const matchesFood = (name: string, query: string) => {
  const n = searchable(name);
  return searchable(query)
    .split(/\s+/)
    .every((w) => n.includes(w));
};

const nutrient = (v: unknown) => (v === null || v === undefined ? null : Number(v));
/** Linha da tabela de alimentos do banco no formato usado pelos cálculos. */
export const foodFromRow = (r: any): Ingredient => ({
  id: r.id,
  name: r.name,
  group: r.food_group,
  kcal: nutrient(r.kcal),
  protein: nutrient(r.protein_g),
  carbs: nutrient(r.carbs_g),
  fat: nutrient(r.fat_g),
  fiber: nutrient(r.fiber_g),
  note: r.note ?? undefined,
  provenance: r.provenance ?? undefined,
  flags: r.flags ?? undefined,
});

/** "Arroz branco cozido, sem sal" → "sem sal": o que separa dois alimentos de mesmo nome curto. */
export const foodDetail = (name: string) =>
  name.slice(shortFood(name).length).replace(/[(),]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Ordem de vitrine: primeiro um alimento de cada foto (o de nome mais simples), depois as
 * variações com foto e, por fim, os que só têm ilustração.
 */
export function showcaseRank(foods: Ingredient[]): Map<string, number> {
  const first = new Map<string, Ingredient>();
  for (const f of foods) {
    const photo = foodPhoto(f.name);
    if (!photo) continue;
    const had = first.get(photo);
    if (!had || f.name.length < had.name.length) first.set(photo, f);
  }
  return new Map(
    foods.map((f) => {
      const photo = foodPhoto(f.name);
      return [f.id, !photo ? 2 : first.get(photo)!.id === f.id ? 0 : 1];
    }),
  );
}
