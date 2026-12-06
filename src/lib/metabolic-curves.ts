/**
 * Curvas do corpo ao longo do dia para álcool, glicose, proteína, gordura e lactose.
 * Todas são estimativas educativas feitas com modelos publicados e simplificados; variam muito
 * entre pessoas (peso, sexo, genética, comida no estômago, remédios) e não são exames.
 *
 * - Álcool: fórmula de Widmark (1932). C = A / (r·P) − β·t, com r = 0,68 (homem) ou 0,55 (mulher)
 *   e β = 0,15 g/L/h (média de centenas de testes; faixa 0,10 a 0,25). A absorção é de 1ª ordem.
 * - Glicose: variação (Δ mg/dL) sobre o jejum. Sobe com o carboidrato líquido e demora mais com
 *   gordura, proteína e fibra; um exercício logo após comer reduz o pico.
 * - Proteína, gordura, lactose: curva de absorção oral (mesma matemática dos medicamentos),
 *   somada por refeição e ponderada pelos gramas.
 */
import { singleDose, type Compound } from "./drug-kinetics";

const MIN = 60_000;

/* -------------------------------- álcool -------------------------------- */

/** withFood: bebida tomada com refeição (de 2 h antes até 30 min depois). */
export type AlcoholDose = { t: number; g: number; withFood?: boolean };
/**
 * Com comida no estômago o álcool passa mais devagar e parte é metabolizada antes do sangue:
 * pico de BAC cerca de metade do jejum (Jones et al., Br J Clin Pharmacol 1997: 13–18 vs 31 mg/dl)
 * e eliminação 1–2 h mais cedo. Modelo calibrado para o pico com comida ficar em ~50–55% do jejum:
 * absorção 1,5/h (jejum 2,5/h) e 80% do etanol chegando ao sangue. (Antes 1,0/h e 60% davam só
 * ~20% do jejum: 3 latas com refeição apareciam como quase nada.)
 */
const FED_KA = 1.5;
const FED_BIOAVAILABILITY = 0.8;
export const WIDMARK_R = { m: 0.68, f: 0.55, x: 0.6 } as const;
export const ELIMINATION_G_L_H = 0.15;
const ABSORPTION_KA = 2.5; // 1/h → pico entre 30 e 60 minutos em jejum

export const sexKey = (sex: string | null | undefined): "m" | "f" | "x" => {
  const s = (sex ?? "").trim().toLowerCase();
  if (/^(f|fem)/.test(s)) return "f";
  if (/^(m|masc)/.test(s)) return "m";
  return "x";
};

/** Álcool no sangue (g/L) a cada `stepMin` minutos entre `from` e `to`, simulando desde a 1ª dose. */
export function bacSeries(
  doses: AlcoholDose[],
  who: { weightKg: number | null; sex: string | null },
  from: number,
  to: number,
  stepMin = 5,
  beta = ELIMINATION_G_L_H,
): { t: number; v: number }[] {
  const out: { t: number; v: number }[] = [];
  const sorted = [...doses].filter((d) => d.g > 0).sort((a, b) => a.t - b.t);
  const vol = (who.weightKg && who.weightKg > 20 ? who.weightKg : 70) * WIDMARK_R[sexKey(who.sex)];
  const first = sorted.length ? Math.min(from, sorted[0].t) : from;
  const lead = Math.ceil((from - first) / MIN);
  const startT = from - lead * MIN;
  const dt = 1 / 60; // h
  const take = 1 - Math.exp(-ABSORPTION_KA * dt);
  let gut = 0;
  let gutFed = 0;
  const takeFed = 1 - Math.exp(-FED_KA * dt);
  let conc = 0;
  let next = 0;
  const total = Math.ceil((to - startT) / MIN);
  for (let i = 0; i <= total; i++) {
    const t = startT + i * MIN;
    while (next < sorted.length && sorted[next].t <= t) {
      const d = sorted[next++];
      if (d.withFood) gutFed += d.g * FED_BIOAVAILABILITY;
      else gut += d.g;
    }
    const movedFed = gutFed * takeFed;
    gutFed -= movedFed;
    const moved = gut * take + movedFed;
    gut -= gut * take;
    conc = Math.max(0, conc + moved / vol - beta * dt);
    if (t >= from && (t - from) % (stepMin * MIN) === 0) out.push({ t, v: conc });
  }
  return out;
}

export type BacBand = { key: string; label: string; tone: "ok" | "warn" | "danger" };

/** Em que faixa está o álcool no sangue (g/L). Referências gerais e a Lei Seca brasileira. */
export function bacBand(v: number): BacBand {
  if (v < 0.02) return { key: "zero", label: "Sem álcool no sangue (estimado)", tone: "ok" };
  if (v < 0.3)
    return {
      key: "leve",
      label: "Efeito leve, mas qualquer álcool já é infração para quem dirige (Lei Seca)",
      tone: "warn",
    };
  if (v < 0.6)
    return { key: "medio", label: "Reflexos e atenção reduzidos. Não dirija.", tone: "warn" };
  if (v < 1.5)
    return {
      key: "crime",
      label: "Acima de 0,6 g/L (6 dg/L): limite do crime de trânsito. Não dirija.",
      tone: "danger",
    };
  if (v < 3)
    return {
      key: "alto",
      label: "Intoxicação importante: risco de queda, vômito e apagão. Pare de beber.",
      tone: "danger",
    };
  return {
    key: "grave",
    label: "Risco de vida. Se houver sono profundo ou vômitos, ligue 192 (SAMU).",
    tone: "danger",
  };
}

export type AlcoholStage = {
  key: string;
  label: string;
  from: number;
  to: number;
  tone: "ok" | "warn" | "danger";
  symptoms: string;
};

/** Estágios do álcool no sangue (g/L) e o que costuma acontecer em cada um. Varia com tolerância, peso e sexo. */
export const ALCOHOL_STAGES: AlcoholStage[] = [
  {
    key: "leve",
    label: "Efeito leve",
    from: 0.02,
    to: 0.3,
    tone: "warn",
    symptoms: "Relaxamento, sensação de calor, leve desinibição. Reflexos já começam a cair.",
  },
  {
    key: "desinibicao",
    label: "Desinibição",
    from: 0.3,
    to: 0.6,
    tone: "warn",
    symptoms: "Fala mais alta, julgamento e atenção reduzidos, visão lateral pior. Não dirija.",
  },
  {
    key: "descoordenacao",
    label: "Descoordenação",
    from: 0.6,
    to: 1,
    tone: "danger",
    symptoms: "Reação lenta, equilíbrio ruim, decisões arriscadas, mais urina e desidratação.",
  },
  {
    key: "embriaguez",
    label: "Embriaguez",
    from: 1,
    to: 1.5,
    tone: "danger",
    symptoms: "Fala arrastada, visão dupla, náusea, andar instável, emoções oscilando.",
  },
  {
    key: "confusao",
    label: "Confusão e vômitos",
    from: 1.5,
    to: 3,
    tone: "danger",
    symptoms: "Desorientação, vômitos, perda de memória (apagão), risco de queda e de engasgar.",
  },
  {
    key: "risco",
    label: "Risco de vida",
    from: 3,
    to: Infinity,
    tone: "danger",
    symptoms: "Sono profundo que não acorda, respiração lenta, frio. Ligue 192 (SAMU).",
  },
];

export type StageWindow = AlcoholStage & {
  /** Primeiro e último instante da série dentro do estágio (null se nunca chega lá). */
  enter: number | null;
  leave: number | null;
  /** Ainda dentro do estágio no último ponto da série. */
  openEnded: boolean;
};

/** Horários estimados de entrada e saída de cada estágio, a partir da série de álcool no sangue. */
export function stageWindows(series: { t: number; v: number }[]): StageWindow[] {
  return ALCOHOL_STAGES.map((st) => {
    const inside = series.filter((p) => p.v >= st.from && p.v < st.to);
    if (!inside.length) return { ...st, enter: null, leave: null, openEnded: false };
    const last = series[series.length - 1];
    return {
      ...st,
      enter: inside[0].t,
      leave: inside[inside.length - 1].t,
      openEnded: last.v >= st.from && last.v < st.to,
    };
  });
}

/** Estágio em que o valor se encontra (null se abaixo de 0,02 g/L). */
export const stageAt = (v: number) => ALCOHOL_STAGES.find((s) => v >= s.from && v < s.to) ?? null;

/* -------------------------------- glicose -------------------------------- */

export type MealMacro = {
  t: number;
  carbs: number;
  fiber: number;
  fat: number;
  protein: number;
  liquid: boolean;
};
export type Move = { t: number; minutes: number };

/** Δ de glicose (mg/dL) acima do jejum, somando as refeições, no instante `at`. */
export function glucoseDelta(
  meals: MealMacro[],
  moves: Move[],
  weightKg: number | null,
  at: number,
): number {
  const w = weightKg && weightKg > 20 ? weightKg : 70;
  let sum = 0;
  for (const m of meals) {
    const minutes = (at - m.t) / MIN;
    if (minutes <= 0) continue;
    const net = Math.max(0, m.carbs - 0.5 * m.fiber);
    if (net < 1) continue;
    const slow = Math.min(0.3, m.fat * 0.004 + m.protein * 0.003);
    const raw = net * 0.9 * (1 - slow) * Math.sqrt(70 / w);
    const peak = 110 * (1 - Math.exp(-raw / 110));
    let tp = Math.min(110, 40 + 0.8 * m.fat + 0.4 * m.protein + 0.8 * m.fiber);
    if (m.liquid && m.fat < 5) tp *= 0.75;
    const walked = moves
      .filter((a) => a.t >= m.t && a.t <= m.t + 120 * MIN)
      .reduce((s, a) => s + a.minutes, 0);
    const calm = 1 - Math.min(0.35, walked * 0.01);
    const x = minutes / tp;
    sum += peak * calm * Math.pow(x * Math.exp(1 - x), 2);
  }
  return sum;
}

export type GlucoseBand = { key: string; label: string; tone: "ok" | "warn" | "danger" };
export function glucoseBand(delta: number): GlucoseBand {
  if (delta < 5) return { key: "base", label: "Perto do nível de jejum", tone: "ok" };
  if (delta < 30) return { key: "suave", label: "Subida suave", tone: "ok" };
  if (delta < 60) return { key: "moderada", label: "Subida moderada", tone: "warn" };
  return { key: "alta", label: "Pico alto: refeição muito rica em carboidrato", tone: "danger" };
}

/* ----------------------- proteína, gordura e lactose ----------------------- */

const kin = (key: string, label: string, tmaxH: number, halfLifeH: number): Compound => ({
  key,
  label,
  match: /$^/,
  group: "nutriente",
  tmaxH,
  halfLifeH,
  onsetMin: 0,
  effectH: halfLifeH * 3,
  effectMode: "plasma",
  note: "",
});

export const PROTEIN_KINDS = {
  whey: kin("whey", "Whey / proteína em pó", 1.0, 1.4),
  ovo: kin("ovo", "Ovo", 1.5, 2.0),
  caseina: kin("caseina", "Caseína", 3.5, 4.0),
  vegetal: kin("vegetal", "Proteína vegetal", 2.5, 3.0),
  mista: kin("mista", "Refeição mista (carne, frango, peixe, laticínio)", 2.0, 2.2),
} as const;
export type ProteinKind = keyof typeof PROTEIN_KINDS;

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Tipo de proteína pelo texto do registro: define a velocidade de chegada dos aminoácidos. */
export function proteinKind(text: string): ProteinKind {
  const t = plain(text);
  if (/whey|proteina (em po|isolad|hidrolis)|albumina|shake|suplemento proteic/.test(t))
    return "whey";
  if (/caseina/.test(t)) return "caseina";
  if (/\bovos?\b|omelete|ovo mexido/.test(t)) return "ovo";
  if (/feijao|soja|lentilha|grao.de.bico|tofu|ervilha|proteina vegetal/.test(t)) return "vegetal";
  return "mista";
}

export const FAT_KINETICS = kin("gordura", "Gordura da refeição", 3.5, 2.5);
export const LACTOSE_KINETICS = kin("lactose", "Lactose no intestino", 0.75, 1.0);

export type Load = { t: number; g: number; kind?: Compound };

/** g "equivalentes ao pico" circulando no instante `at` (cada refeição vale seus gramas no pico). */
export function loadAt(loads: Load[], base: Compound, at: number): number {
  let sum = 0;
  for (const l of loads) {
    const h = (at - l.t) / 3_600_000;
    if (h <= 0 || h > 36) continue;
    sum += l.g * singleDose(l.kind ?? base, h);
  }
  return sum;
}

/** Dose de proteína (g/kg) que estimula bem a síntese muscular numa refeição (0,25 a 0,40). */
export const PROTEIN_PER_MEAL_G_KG = [0.25, 0.4] as const;
