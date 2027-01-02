import { beverageCategory, type BeverageKind } from "./care-intake-categories";
import { drinkPresets } from "./drink-presets";
import { isLiquid, parseFoodText } from "./food-parser";
import { normalize } from "./food-search";

export type DetectedDrink = {
  key: string;
  label: string;
  text: string;
  ml: number;
  kind: BeverageKind;
};

/** Tipo de bebida (registro de hidratação) a partir do nome do líquido encontrado no alimento. */
export function liquidKindOf(name: string): BeverageKind {
  const n = name.toLowerCase();
  if (/água de coco|agua de coco/.test(n)) return "agua_coco";
  if (/água|agua/.test(n)) return "agua";
  if (/suco|limonada|caldo de cana/.test(n)) return "suco";
  if (/chá|cha /.test(n)) return "cha";
  if (/café|cafe/.test(n)) return "cafe";
  if (/leite|achocolatado|nescau/.test(n)) return "leite";
  if (/vitamina|smoothie|shake/.test(n)) return "vitamina";
  if (/refrigerante|refri|guaraná|coca/.test(n)) return "refrigerante";
  if (/isot[oô]nico/.test(n)) return "isotonico";
  if (/energ[eé]tico/.test(n)) return "energetico";
  return "outra";
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const water: DetectedDrink[] = [
  [200, "Copo de água"],
  [300, "Copo grande de água"],
  [500, "Garrafinha de água"],
].map(([ml, label]) => ({
  key: `agua:${ml}`,
  label: String(label),
  text: "Água",
  ml: Number(ml),
  kind: "agua",
}));
const CARDS: DetectedDrink[] = [
  ...water,
  ...drinkPresets.map((p) => ({
    key: p.key,
    label: p.label,
    text: capital(p.text),
    ml: p.ml,
    kind: p.kind,
  })),
];

/** Sopas, caldos e iogurte são líquidos na conta de água, mas quem busca quer o alimento. */
const eaten = /^(sopa|sopao|caldo_piranha|tacaca|iogurte)/;
export const isDrinkId = (id: string) => isLiquid(id) && !eaten.test(id);
const isDrink = isDrinkId;
const small = new Set(["de", "da", "do", "com", "um", "uma", "e"]);
const vessel = /^(copos?|xicaras?|canecas?|latas?|garrafas?|garrafinhas?|tacas?|doses?)$/;

/** O texto é só bebida (café, suco…), sem nenhum alimento junto. */
export const onlyDrink = (text: string) => {
  const typed = parseFoodText(text);
  return typed.length > 0 && typed.every((f) => isDrink(f.id));
};

/**
 * Lê o que foi digitado na busca de alimentos. `isDrink` diz se é uma bebida (e não um alimento de
 * nome parecido, como leite condensado ou cocada); `cards` são as bebidas para tocar.
 */
export function detectDrink(
  query: string,
  foodLabels: string[],
  limit = 12,
): { isDrink: boolean; cards: DetectedDrink[] } {
  const q = normalize(query);
  if (q.length < 2) return { isDrink: false, cards: [] };
  const asked = Number(q.match(/(\d+)\s*ml\b/)?.[1]);
  const ml = asked >= 10 && asked <= 1500 ? asked : null;
  const all = q
    .replace(/\d+([.,]\d+)?\s*(ml|litros?|l)?\b/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const words = all.filter((w) => !small.has(w) && !vessel.test(w));
  // Só "copo de…": ainda não dá para saber de quê.
  if (!words.length) return { isDrink: false, cards: [] };

  /** 2: a primeira palavra é a digitada; 1: só começa igual; 0: aparece depois ou não aparece. */
  const strength = (label: string) => {
    const f = normalize(label).split(/[\s(/-]+/)[0];
    return f === words[0] ? 2 : f.startsWith(words[0]) ? 1 : 0;
  };
  const rank = (c: DetectedDrink) => Math.max(strength(c.label), strength(c.text));
  const cards = CARDS.filter((c) => {
    const hay = normalize(`${c.label} ${c.text}`).split(/[\s(),/-]+/);
    return words.every((t) => hay.some((w) => w.startsWith(t)));
  })
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, limit)
    .map((c) => (ml ? { ...c, ml } : c));

  const typed = parseFoodText(query);
  // "Leite cond" lembra leite, mas todas as palavras batem com um alimento e com nenhuma bebida.
  const isFoodName =
    !cards.length &&
    foodLabels.some((l) => {
      const hay = normalize(l).split(/[\s(),/-]+/);
      return words.every((t) => hay.some((w) => w.startsWith(t)));
    });
  const allDrinks = !isFoodName && typed.length > 0 && typed.every((f) => isDrink(f.id));
  const someFood = typed.some((f) => !isDrink(f.id));
  const drinkRanks = cards.map(rank);
  const foodRanks = foodLabels.map(strength);
  const drinkRank = Math.max(0, ...drinkRanks);
  const foodRank = Math.max(0, ...foodRanks);
  // Empate no começo da palavra ("caf"): vale o lado com mais opções.
  const tie =
    drinkRank === 1 &&
    foodRank === 1 &&
    !typed.length &&
    drinkRanks.filter((r) => r === 1).length > foodRanks.filter((r) => r === 1).length;
  const yes =
    allDrinks || tie || (drinkRank > foodRank && !(someFood && words.length > 1 && !cards.length));

  // Bebida reconhecida que não está nos cartões: oferece exatamente o que foi digitado.
  if (allDrinks && !cards.length) {
    const kind = liquidKindOf(typed[0].name);
    cards.push({
      key: "digitada",
      label: capital(query.trim()),
      text: capital(query.trim()),
      ml: ml ?? Math.min(1500, Math.max(10, Math.round(typed[0].grams))),
      kind: beverageCategory(kind) ? kind : "outra",
    });
  }
  return { isDrink: yes && cards.length > 0, cards };
}
