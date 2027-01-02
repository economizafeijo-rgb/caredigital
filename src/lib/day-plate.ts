import { groupMeals } from "./meals";
import { isDrinkId } from "./drink-detect";
import type { DrinkLink } from "./meal-drink-copy";
import {
  measureUnit,
  sumNutrients,
  type AddedPart,
  type Nutrients,
  type ParsedFood,
} from "./food-parser";

/** Nutrientes que o prato do dia sabe repartir. */
export type PlateKey = "kcal" | "protein" | "carbs" | "fat" | "fiber";

export type PlateEntry = {
  at: string;
  text: string;
  source: string;
  foods: ParsedFood[];
  direct?: Nutrients;
  grams?: number;
  foodId?: string;
  foodName?: string;
  amountMl?: number;
  entryType?: "meal" | "beverage" | "food";
  entryId?: string;
  kind?: string;
  /** Água: fica na tabela da hidratação. */
  water?: boolean;
  /** Cópias, na hidratação, dos líquidos escritos nesta refeição. */
  copies?: DrinkLink[];
};

export type PlateItem = {
  key: string;
  name: string;
  qty: number;
  unit: string;
  n: Nutrients;
  /** Em quantos registros do dia o alimento apareceu. */
  times: number;
  /** Açúcar, mel ou sal colocado no alimento, já somado em `n`. */
  added?: AddedPart[];
  /** Vai no copo, ao lado do prato. */
  drink?: boolean;
};

/** "Farofa de mandioca temperada (caseira), pronta" → "Farofa de mandioca temperada". */
export const shortFood = (name: string) => name.split(/,|\s\(/)[0].trim();

export const entryNutrients = (e: PlateEntry): Nutrients =>
  e.direct ?? sumNutrients(e.foods.map((f) => f.nutrients));

/**
 * Refeições do dia com a bebida de cada uma, inclusive a água tomada junto. A água avulsa fica só
 * na Hidratação.
 */
export const foodMeals = <T extends PlateEntry>(entries: T[], waters: T[] = []) =>
  groupMeals([...entries.filter((e) => !e.water), ...waters])
    .map((m) => {
      if (!m.drinksOnly) return m;
      const list = m.entries.filter((e) => !e.water);
      return list.length
        ? {
            ...m,
            title: list.length > 1 ? "Bebidas" : "Bebida",
            at: list[0].at,
            until: list.at(-1)!.at,
            entries: list,
          }
        : { ...m, entries: list };
    })
    .filter((m) => !m.drinksOnly || m.entries.some((e) => entryNutrients(e).kcal))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

/** Um item por alimento ou bebida do registro. */
export function entryItems(e: PlateEntry): PlateItem[] {
  if (!e.direct && e.foods.length)
    return e.foods.map((f) => ({
      // Café com açúcar e café puro são itens diferentes.
      key: [f.id, ...(f.added ?? []).map((a) => a.id)].join("+"),
      name: shortFood(f.name),
      qty: f.grams,
      unit: measureUnit(f.id),
      n: f.nutrients,
      times: 1,
      added: f.added,
      drink: isDrinkId(f.id),
    }));
  const name = shortFood(e.foodName ?? (e.text || e.source).split(" · ")[0]);
  return [
    {
      key: e.foodId ?? name.toLowerCase(),
      name: name.charAt(0).toUpperCase() + name.slice(1),
      qty: e.amountMl ?? e.grams ?? 0,
      unit: e.amountMl ? "ml" : measureUnit(e.foodId ?? ""),
      n: entryNutrients(e),
      times: 1,
      drink: e.entryType === "beverage" || isDrinkId(e.foodId ?? ""),
    },
  ];
}

export type Cup<T extends PlateEntry = PlateEntry> = { id: string; item: PlateItem; entry: T };
/** Cada bebida da refeição, com o registro de onde ela veio. */
export const mealCups = <T extends PlateEntry>(entries: T[]): Cup<T>[] =>
  entries.flatMap((entry, i) =>
    entryItems(entry)
      .map((item, k) => ({
        id: `copo:${entry.entryId ?? i}:${k}`,
        // O nome que a pessoa escolheu: "Suco de laranja", e não o nome completo da tabela.
        item: entry.entryType === "beverage" ? { ...item, name: entry.text.split(" · ")[0] } : item,
        entry,
      }))
      .filter((c) => c.item.drink),
  );

/** Junta o mesmo alimento de registros diferentes. */
export function mergeItems(entries: PlateEntry[]): PlateItem[] {
  const out = new Map<string, PlateItem>();
  for (const item of entries.flatMap(entryItems)) {
    const had = out.get(item.key);
    out.set(
      item.key,
      had
        ? {
            ...had,
            qty: had.qty + item.qty,
            n: sumNutrients([had.n, item.n]),
            times: had.times + 1,
            added: [...(had.added ?? []), ...(item.added ?? [])],
          }
        : item,
    );
  }
  return [...out.values()];
}

export type PlateSlice = {
  id: string;
  items: PlateItem[];
  /** Quanto cada item soma, na ordem de `items`. */
  parts: number[];
  value: number;
  /** Início e fim no prato, de 0 a 1. */
  from: number;
  to: number;
  /** Tamanho da porção no prato, quando difere do trecho da borda. */
  part?: number;
};

/**
 * Reparte o prato: a volta completa é a meta (ou o total, quando passou da meta).
 * Fatias finas demais para ver ou tocar viram uma só, "outros".
 */
export function plateSlices(items: PlateItem[], key: PlateKey, target: number): PlateSlice[] {
  const list = items
    .map((item) => ({ item, v: item.n[key] }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  const total = list.reduce((a, x) => a + x.v, 0);
  const full = Math.max(total, target, 1e-9);
  const big = list.filter((x, i) => i < 7 && x.v / full >= 0.03);
  const rest = list.slice(big.length);
  const groups = big.map((x) => ({ id: x.item.key, items: [x.item], parts: [x.v], value: x.v }));
  if (rest.length)
    groups.push({
      id: rest.length === 1 ? rest[0].item.key : "outros",
      items: rest.map((x) => x.item),
      parts: rest.map((x) => x.v),
      value: rest.reduce((a, x) => a + x.v, 0),
    });
  let at = 0;
  return groups.map((g) => {
    const from = at;
    at += g.value / full;
    return { ...g, from, to: at };
  });
}

/**
 * Prato de uma refeição só. As porções se comparam dentro da refeição; na borda, o trecho dela
 * começa em `from` e usa a parte que ela representa do dia (`full`).
 */
export function mealSlices(items: PlateItem[], key: PlateKey, from: number, full: number) {
  const total = items.reduce((a, i) => a + Math.max(0, i.n[key]), 0);
  const k = total / Math.max(full, total, 1e-9);
  return plateSlices(items, key, 0).map((s) => ({
    ...s,
    part: s.to - s.from,
    from: from + s.from * k,
    to: from + s.to * k,
  }));
}

/** Contorno de uma fatia de círculo centrada em (0,0), começando no alto e no sentido horário. */
export function wedgePath(from: number, to: number, r: number) {
  const span = to - from;
  if (span >= 0.9999) return `M0,${-r}A${r},${r} 0 1 1 0,${r}A${r},${r} 0 1 1 0,${-r}Z`;
  const p = (t: number) => {
    const a = t * Math.PI * 2 - Math.PI / 2;
    return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
  };
  return `M0,0L${p(from)}A${r},${r} 0 ${span > 0.5 ? 1 : 0} 1 ${p(to)}Z`;
}

/** Retângulo que envolve a fatia, para a foto cobrir só o necessário. */
export function wedgeBox(from: number, to: number, r: number) {
  const xs = [0];
  const ys = [0];
  const add = (t: number) => {
    const a = t * Math.PI * 2 - Math.PI / 2;
    xs.push(Math.cos(a) * r);
    ys.push(Math.sin(a) * r);
  };
  add(from);
  add(to);
  for (const q of [0, 0.25, 0.5, 0.75, 1]) if (q > from && q < to) add(q);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
