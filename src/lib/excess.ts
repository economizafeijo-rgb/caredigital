import type { Focus } from "./consumed";
import { dayLoad, type DayMetrics, type Targets } from "./day-metrics";
import { levelOf, type RiskLevel } from "./nutrition-risk";

/**
 * Excessos do dia num lugar só: sal, açúcar, carboidrato, gordura saturada, álcool, cafeína,
 * lactose e calorias, cada um contra o limite da pessoa. Referências: OMS (sódio, açúcares livres
 * e gordura saturada), EFSA/FDA (cafeína) e consumo de baixo risco (álcool).
 */
export type ExcessKey =
  "sal" | "acucar" | "carbo" | "gordura" | "alcool" | "cafeina" | "lactose" | "calorias";
export type ExcessLimits = { caffeineDayMg: number; lactoseDayG: number | null };

export const ALCOHOL_LIMIT_G = 20;
export const SODIUM_LIMIT_MG = 2000;
/** Sal de cozinha tem 40% de sódio. */
export const saltG = (sodiumMg: number) => (sodiumMg * 2.5) / 1000;

type Info = {
  label: string;
  /** Nome curto para a prateleira. */
  short?: string;
  unit: string;
  digits?: number;
  color: string;
  focus: Focus;
  /** Partes do corpo que sentem primeiro. */
  organs: string[];
  now: string;
  scale: string;
  help: string;
};
export const EXCESS: Record<ExcessKey, Info> = {
  sal: {
    label: "Sal",
    unit: "g",
    digits: 1,
    color: "#7dd3fc",
    focus: "sodio",
    organs: ["Coração", "Rins", "Vasos"],
    now: "O corpo segura água para diluir o sódio: a pressão sobe e pés e mãos podem inchar.",
    scale: "Pesa mais na balança por 1 a 3 dias. É água, não gordura.",
    help: "Beba água ao longo do dia e deixe embutidos, queijos salgados e temperos prontos para outro dia.",
  },
  acucar: {
    label: "Açúcar",
    unit: "g",
    color: "#f9a8d4",
    focus: "acucar",
    organs: ["Pâncreas", "Fígado", "Dentes"],
    now: "A glicose sobe rápido e cai em seguida: vem fome, sono e vontade de mais doce.",
    scale: "Sozinho pesa pouco no dia; repetido, vira gordura pelas calorias a mais.",
    help: "Caminhe de 10 a 15 minutos agora e troque a próxima bebida doce por água.",
  },
  carbo: {
    label: "Carboidrato",
    unit: "g",
    color: "#fbbf24",
    focus: "carbs",
    organs: ["Pâncreas", "Músculos"],
    now: "O que não é gasto vira reserva no músculo e no fígado, sempre junto com água.",
    scale: "Cada grama guardado leva cerca de 3 g de água: a balança sobe por poucos dias.",
    help: "Na próxima refeição, aumente a verdura e a proteína e diminua a massa ou o arroz.",
  },
  gordura: {
    label: "Gordura saturada",
    short: "Saturada",
    unit: "g",
    color: "#fcd34d",
    focus: "saturada",
    organs: ["Coração", "Vasos"],
    now: "A digestão fica mais lenta. Com frequência, eleva o colesterol LDL.",
    scale: "Tem 9 kcal por grama: pesa pelas calorias, não por água.",
    help: "Prefira grelhado ou cozido e tire a gordura aparente da carne.",
  },
  alcool: {
    label: "Álcool",
    unit: "g",
    digits: 1,
    color: "#fda4af",
    focus: "alcool",
    organs: ["Fígado", "Cérebro", "Sono"],
    now: "O fígado para o resto para eliminar o álcool, e você perde mais água na urina.",
    scale: "A balança pode baixar no dia por perda de água e voltar no dia seguinte.",
    help: "Pare por hoje, beba água, coma algo e não dirija.",
  },
  cafeina: {
    label: "Cafeína",
    unit: "mg",
    color: "#d6a06a",
    focus: "cafeina",
    organs: ["Coração", "Cérebro", "Sono"],
    now: "Acelera o coração, pode dar tremor e azia, e atrapalha o sono por horas.",
    scale: "Quase não muda o peso.",
    help: "Fique na água até amanhã; chá-preto, refrigerante de cola e energético também contam.",
  },
  lactose: {
    label: "Lactose",
    unit: "g",
    digits: 1,
    color: "#bfdbfe",
    focus: "lactose",
    organs: ["Intestino"],
    now: "Acima do que você tolera, pode dar gases, cólica e diarreia em algumas horas.",
    scale: "O inchaço da barriga é gás e líquido: passa em um ou dois dias.",
    help: "Troque por versões sem lactose e observe os sintomas.",
  },
  calorias: {
    label: "Calorias",
    unit: "kcal",
    color: "#fb923c",
    focus: "calorias",
    organs: ["Corpo todo"],
    now: "O que sobra do gasto do dia é guardado como gordura.",
    scale: "Cerca de 7.700 kcal a mais viram 1 kg. Um dia só muda muito pouco.",
    help: "Não pule a próxima refeição: faça um prato menor, com salada e proteína.",
  },
};

export type Excess = {
  key: ExcessKey;
  value: number;
  limit: number;
  pct: number;
  level: RiskLevel;
};

/** Todos os limites que valem para a pessoa, do mais estourado ao mais tranquilo. */
export function excessesOf(d: DayMetrics, targets: Targets, limits: ExcessLimits): Excess[] {
  const load = dayLoad(d);
  const kcal = targets.kcal ?? 2000;
  const rows: [ExcessKey, number, number | null][] = [
    ["sal", saltG(load.sodiumMg), saltG(SODIUM_LIMIT_MG)],
    ["acucar", load.sugarG, Math.max(25, Math.round((kcal * 0.1) / 4))],
    ["carbo", d.carbs, targets.carbs],
    ["gordura", load.satFatG, Math.max(10, Math.round((kcal * 0.1) / 9))],
    ["alcool", d.extras?.alcoholG ?? 0, ALCOHOL_LIMIT_G],
    ["cafeina", d.extras?.caffeineMg ?? 0, limits.caffeineDayMg],
    ["lactose", d.extras?.lactoseG ?? 0, limits.lactoseDayG],
    ["calorias", d.kcal, targets.kcal],
  ];
  return rows
    .filter((r): r is [ExcessKey, number, number] => Boolean(r[2] && r[2] > 0))
    .map(([key, value, limit]) => {
      const pct = value / limit;
      // Calorias e carboidrato são metas, não tetos de segurança: 10% a mais ainda é normal.
      const soft = key === "calorias" || key === "carbo" ? 1.1 : 1;
      return { key, value, limit, pct, level: levelOf(pct / soft) };
    })
    .sort((a, b) => b.pct - a.pct);
}
export const isOver = (e: Excess) => e.level === "over" || e.level === "severe";
