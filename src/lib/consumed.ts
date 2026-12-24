import { acreDayHour, type DayMetrics, type FoodEntry } from "./day-metrics";
import { isLiquid, parseFoodText } from "./food-parser";
import { detectAlcohol, detectCaffeine, detectLactose } from "./intake-detect";
import { foodLoad } from "./nutrition-risk";

/** Um registro real do dia (alimento, bebida, ida ao banheiro ou dose), pronto para mostrar. */
export type Intake = {
  id: string;
  at: string;
  kind: "alimento" | "bebida" | "miccao" | "dose";
  name: string;
  /** Quantidade em g ou ml; null quando não foi informada. */
  amount: number | null;
  unit: "g" | "ml";
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  caffeineMg?: number;
  sodiumMg?: number;
  sugarG?: number;
  satFatG?: number;
  note?: string;
};
export type Focus =
  | "tudo"
  | "calorias"
  | "proteina"
  | "carbs"
  | "gordura"
  | "agua"
  | "bebidas"
  | "cafeina"
  | "sodio"
  | "acucar"
  | "saturada"
  | "alcool"
  | "lactose"
  | "miccao"
  | "medicacao"
  | "suplementos";

const MACROS = ["kcal", "protein", "carbs", "fat"] as const;
const none = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const isDrink = (f: FoodEntry) => f.source === "Bebida";

/** Separa "120 g de frango, 130 g de arroz" em itens; a soma continua igual ao total gravado. */
function split(f: FoodEntry, n: number): Intake[] {
  const base = { at: f.at, kind: "alimento" as const };
  if (f.source === "Biblioteca alimentar") {
    const cut = f.label.lastIndexOf(" · ");
    return [
      {
        ...base,
        ...pickMacros(f),
        id: `a${f.at}-${n}`,
        name: capital(cut > 0 ? f.label.slice(0, cut) : f.label),
        amount: Number.parseFloat(f.label.slice(cut + 3)) || null,
        unit: "g",
      },
    ];
  }
  const parts = parseFoodText(f.label);
  if (!parts.length)
    return [
      { ...base, ...pickMacros(f), id: `a${f.at}-${n}`, name: f.label, amount: null, unit: "g" },
    ];
  const sum = (k: (typeof MACROS)[number]) => parts.reduce((t, p) => t + p.nutrients[k], 0);
  const loads = parts.map((p) => foodLoad([p]));
  const weight = parts.reduce((t, p) => t + p.grams, 0);
  return parts.map((p, i) => {
    const own = { ...none };
    for (const k of MACROS) {
      const total = sum(k);
      own[k] = total > 0 ? (p.nutrients[k] * f[k]) / total : (f[k] * p.grams) / weight;
    }
    return {
      ...base,
      ...own,
      sodiumMg: loads[i].sodiumMg,
      sugarG: loads[i].sugarG,
      satFatG: loads[i].satFatG,
      id: `a${f.at}-${n}-${i}`,
      name: p.name,
      amount: p.grams,
      unit: isLiquid(p.id) ? "ml" : "g",
    };
  });
}
const pickMacros = (f: FoodEntry) => ({
  sodiumMg: f.sodiumMg,
  sugarG: f.sugarG,
  satFatG: f.satFatG,
  kcal: f.kcal,
  protein: f.protein,
  carbs: f.carbs,
  fat: f.fat,
});

const memo = new WeakMap<DayMetrics, Intake[]>();
/** Tudo o que foi registrado no dia, na ordem do relógio. Só registros reais, nada de exemplo. */
export function intakesOf(d: DayMetrics): Intake[] {
  const known = memo.get(d);
  if (known) return known;
  const drinks = d.foods.filter(isDrink);
  const used = new Set<FoodEntry>();
  const list: Intake[] = [
    ...d.foods.filter((f) => !isDrink(f)).flatMap(split),
    ...d.water.map((w, i): Intake => {
      const name = w.name || "Água";
      const same = drinks.find(
        (f) => !used.has(f) && f.at === w.at && f.label.startsWith(`${name} ·`),
      );
      if (same) used.add(same);
      return {
        ...(same ? pickMacros(same) : none),
        id: `b${w.at}-${i}`,
        at: w.at,
        kind: "bebida",
        name: capital(name),
        amount: w.ml,
        unit: "ml",
        caffeineMg: detectCaffeine(name, w.ml)?.mg,
      };
    }),
    ...(d.extras?.urineLog ?? []).map((u, i): Intake => ({
      ...none,
      id: `m${u.at}-${i}`,
      at: u.at,
      kind: "miccao",
      name: "Ida ao banheiro",
      amount: u.ml ?? null,
      unit: "ml",
      note: u.volume ? `Volume ${u.volume}` : undefined,
    })),
  ];
  // Cafeína anotada à mão ou vinda de alimento: entra como informação do próprio registro.
  for (const [i, c] of (d.extras?.caffeineLog ?? []).entries()) {
    const near = list.find(
      (x) => x.at === c.at && x.kind === "alimento" && detectCaffeine(x.name, x.amount ?? 1),
    );
    if (near && !near.caffeineMg) near.caffeineMg = c.mg;
    else
      list.push({
        ...none,
        id: `c${c.at}-${i}`,
        at: c.at,
        kind: "bebida",
        name: c.label || "Cafeína anotada",
        amount: null,
        unit: "ml",
        caffeineMg: c.mg,
      });
  }
  list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  memo.set(d, list);
  return list;
}

const dose = (e: DayMetrics["medication"]["entries"][number], i: number): Intake => ({
  ...none,
  id: `d${e.at}-${i}`,
  at: e.at,
  kind: "dose",
  name: e.name,
  amount: null,
  unit: "g",
  note: /^\d/.test(e.slot) ? `Horário previsto: ${e.slot}` : undefined,
});

const isWater = (name: string) => /^[aá]gua( mineral| filtrada| gelada)?$/i.test(name.trim());
/** Quanto o registro soma na medida em foco. */
export function valueIn(focus: Focus, x: Intake): number {
  switch (focus) {
    case "proteina":
      return x.protein;
    case "carbs":
      return x.carbs;
    case "gordura":
      return x.fat;
    case "cafeina":
      return x.caffeineMg ?? 0;
    case "sodio":
      return x.sodiumMg ?? 0;
    case "acucar":
      return x.sugarG ?? 0;
    case "saturada":
      return x.satFatG ?? 0;
    case "alcool":
      return x.kind === "bebida" ? (detectAlcohol(x.name, x.amount ?? 0)?.g ?? 0) : 0;
    case "lactose":
      return x.kind === "alimento" || x.kind === "bebida"
        ? (detectLactose(x.name, x.amount ?? 0)?.g ?? 0)
        : 0;
    case "agua":
    case "bebidas":
      return x.amount ?? 0;
    case "miccao":
    case "medicacao":
    case "suplementos":
      return 1;
    default:
      return x.kcal;
  }
}
/** Registros do dia que contam para a medida; `hour` limita a uma hora do dia. */
export function intakesFor(d: DayMetrics, focus: Focus, hour?: number | null): Intake[] {
  let list: Intake[];
  if (focus === "medicacao") {
    const done = d.medication.tasks
      .filter((t) => t.completedAt)
      .map((t, i): Intake => ({
        ...none,
        id: `t${t.scheduledAt}-${i}`,
        at: t.completedAt as string,
        kind: "dose",
        name: t.title,
        amount: null,
        unit: "g",
      }));
    list = [...d.medication.entries.map(dose), ...done];
  } else if (focus === "suplementos") list = d.supplements.entries.map(dose);
  else {
    const all = intakesOf(d);
    if (focus === "tudo") list = all;
    else if (focus === "miccao") list = all.filter((x) => x.kind === "miccao");
    else if (focus === "agua") list = all.filter((x) => x.kind === "bebida" && x.amount);
    else if (focus === "bebidas")
      list = all.filter((x) => x.kind === "bebida" && x.amount && !isWater(x.name));
    else list = all.filter((x) => valueIn(focus, x) >= (focus === "calorias" ? 1 : 0.1));
  }
  return hour == null ? list : list.filter((x) => acreDayHour(x.at).hour === hour);
}
export const sumOf = (d: DayMetrics, focus: Focus) =>
  intakesFor(d, focus).reduce((t, x) => t + valueIn(focus, x), 0);

const n = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
export const clockOf = (at: string) =>
  new Date(at).toLocaleTimeString("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  });
/** Valor do registro na medida em foco, com unidade. */
export function valueText(focus: Focus, x: Intake): string {
  if (x.kind === "dose") return clockOf(x.at);
  if (x.kind === "miccao") return x.amount ? `${n(x.amount)} ml` : clockOf(x.at);
  if (focus === "agua" || focus === "bebidas") return `${n(x.amount ?? 0)} ml`;
  if (focus === "cafeina") return `${n(x.caffeineMg ?? 0)} mg`;
  if (focus === "sodio") return `${n(x.sodiumMg ?? 0)} mg de sódio`;
  if (focus === "calorias") return `${n(x.kcal)} kcal`;
  if (focus === "tudo")
    return x.kcal >= 1 ? `${n(x.kcal)} kcal` : x.amount ? `${n(x.amount)} ${x.unit}` : "";
  return `${n(valueIn(focus, x), 1)} g`;
}
export const amountText = (x: Intake) => (x.amount ? `${n(x.amount)} ${x.unit}` : "");
