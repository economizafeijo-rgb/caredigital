import {
  activityKcal,
  HOUR,
  insensibleMlPerHour,
  restingKcalPerDay,
  SWEAT_ML_PER_MIN,
  urineMl,
  type Profile,
} from "./body-engine";
import { acreAddDays, acreStartOfDay } from "./acre-time";
import { acreDayHour, dayLoad, type DayMetrics, type WeightEntry } from "./day-metrics";

/**
 * Peso ao vivo: parte da última pesagem e estima o peso de agora com o que foi registrado.
 *
 * - Tecido (gordura e músculo): calorias comidas − gasto do dia, a 7.700 kcal por kg.
 * - Água presa no corpo: sal e carboidrato ACIMA do costume da própria pessoa seguram água por
 *   1 a 3 dias; álcool faz perder água no dia. É a parte que sobe e desce sem ser gordura.
 * - Na balança agora: soma o que ainda está dentro do corpo (comida e bebida do dia) e desconta
 *   urina, suor e respiração.
 *
 * Aprendizado: a cada pesagem, um filtro de Kalman compara o previsto com o real e corrige dois
 * números da pessoa: quanto ela gasta por dia e quanto o corpo dela segura de água. As curvas
 * passadas são refeitas com o que foi aprendido. É estimativa educativa, não é exame.
 */
export const KCAL_PER_KG = 7700;
/** Água retida (kg) por mg de sódio, g de carboidrato e g de álcool além do costume. */
const SALT_KG = 0.00025;
const CARB_KG = 0.0025;
const ALCOHOL_KG = -0.004;
/** De um dia para o outro sobra cerca de metade da água presa. */
const KEEP = 0.5;
/** Variação normal da balança de um dia para o outro (kg). */
const SCALE_SD = 0.45;
const PRIOR_BURN_SD = 300;
const PRIOR_WATER_SD = 0.5;
export const HISTORY_DAYS = 90;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** O que cada causa mudou no peso (kg). */
export type Parts = { energy: number; salt: number; carbs: number; alcohol: number };
const noParts = (): Parts => ({ energy: 0, salt: 0, carbs: 0, alcohol: 0 });
export const sumParts = (p: Parts) => p.energy + p.salt + p.carbs + p.alcohol;

export type Learned = {
  /** Correção do gasto diário calculado pelo perfil (kcal). */
  burnKcal: number;
  burnSd: number;
  /** Quanto o corpo segura de água em relação à média (1 = média). */
  water: number;
};
const START: Learned = { burnKcal: 0, burnSd: PRIOR_BURN_SD, water: 1 };

/** Uma pesagem real comparada com o que o sistema esperava antes dela. */
export type Check = {
  day: string;
  from: string;
  real: number;
  expected: number;
  error: number;
  /** Erro de quem só repetisse o último peso. */
  naive: number;
  days: number;
  logged: number;
  after: Learned;
};
export type LivePoint = {
  day: string;
  /** Estimativa refeita com o que o sistema já aprendeu; passa pelas pesagens. */
  kg: number;
  /** O que o sistema previa na época, antes de conhecer a pesagem seguinte. */
  before: number | null;
  real: number | null;
  lo: number;
  hi: number;
};
export type DayEffect = Parts & {
  day: string;
  kcal: number;
  burn: number;
  logged: boolean;
};
export type BodyLive = {
  anchor: WeightEntry;
  anchorDays: number;
  /** Peso estimado do corpo agora, comparável ao da manhã em jejum. */
  kg: number;
  lo: number;
  hi: number;
  delta: number;
  trend: "subiu" | "baixou" | "estavel";
  /** O que a balança marcaria se a pessoa subisse nela agora. */
  scaleKg: number;
  inside: { food: number; drinks: number; urine: number; sweat: number; breath: number };
  parts: Parts;
  points: LivePoint[];
  effects: DayEffect[];
  checks: Check[];
  learned: Learned;
  /** Erro médio das últimas pesagens previstas (kg). */
  error: number | null;
  stage: "comecando" | "aprendendo" | "ajustado";
  burnPerDay: number;
  /** Gasto do corpo sem contar atividade, já com o que foi aprendido (kcal por dia). */
  restPerDay: number;
  usualKcal: number | null;
  /** Ritmo de tecido por semana, mantendo a alimentação de costume (kg). */
  weekly: number | null;
  loggedDays: number;
};

export type BodyLiveInput = {
  days: DayMetrics[];
  weights: WeightEntry[];
  profile: Profile;
  nowMs: number;
};

type Base = {
  day: string;
  /** Fração do dia já vivida (1 = dia inteiro). */
  span: number;
  logged: boolean;
  kcal: number;
  burn: number;
  energy: number;
  /** Água segura no FIM do dia, por causa. */
  salt: number;
  carbs: number;
  alcohol: number;
};

/** Parte do dia já comida em média até um instante: refeições vão das 6 h às 21 h. */
const eatenShare = (hours: number) => clamp((hours - 6) / 15, 0, 1);

export function buildBodyLive({ days, weights, profile, nowMs }: BodyLiveInput): BodyLive | null {
  const today = days.at(-1)?.day;
  if (!today) return null;
  const first = days[0].day;
  const seen = new Map<string, WeightEntry>();
  for (const w of weights) if (w.kg > 0 && w.day >= first && w.day <= today) seen.set(w.day, w);
  const weighs = [...seen.values()].sort((a, b) => a.day.localeCompare(b.day));
  const anchor = weighs.at(-1);
  if (!anchor) return null;

  const rest = restingKcalPerDay({ ...profile, weightKg: anchor.kg }) * 1.2;
  // Os 5 METs da atividade já incluem o repouso contado acima.
  const move = (d: DayMetrics) =>
    activityKcal({ t: 0, minutes: d.activityMinutes }, anchor.kg) * (3.8 / 5);
  const burnOf = (d: DayMetrics) => rest + move(d);
  // Dia pela metade não vira jejum: só conta como registrado com ao menos 45% do gasto.
  const complete = (d: DayMetrics) => d.day < today && d.kcal >= burnOf(d) * 0.45;
  const full = days.filter(complete);
  const enough = full.length >= 3;
  const usual = {
    kcal: enough ? mean(full.map((d) => d.kcal)) : null,
    sodium: median(full.map((d) => dayLoad(d).sodiumMg)),
    carbs: median(full.map((d) => d.carbs)),
  };

  /** Efeito de um dia até `hours`; `held` é a água que já vinha presa. */
  const effect = (d: DayMetrics, held: Parts, hours: number): Base => {
    const part = hours / 24;
    const start = acreStartOfDay(d.day).getTime();
    const cut = start + hours * HOUR;
    const foods = part < 1 ? d.foods.filter((f) => Date.parse(f.at) <= cut) : d.foods;
    const got = dayLoad({ foods });
    const kcal = foods.reduce((t, f) => t + f.kcal, 0);
    const carbs = foods.reduce((t, f) => t + f.carbs, 0);
    const open = part < 1;
    const share = open ? eatenShare(hours) : 1;
    const plan = usual.kcal ?? rest;
    // Hoje também: só um café anotado até a noite é falta de registro, não jejum.
    const logged = open ? hours < 11 || kcal >= plan * share * 0.45 : complete(d);
    const burn = rest * part + move(d);
    const eaten = logged ? kcal : (usual.kcal ?? rest + move(d)) * part;
    const extra = (v: number, normal: number, max: number) =>
      logged && enough ? clamp(v - normal * share, open ? 0 : -max, max) : 0;
    const keep = KEEP ** part;
    return {
      day: d.day,
      span: part,
      logged,
      kcal: eaten,
      burn,
      energy: (eaten - burn) / KCAL_PER_KG,
      salt: held.salt * keep + extra(got.sodiumMg, usual.sodium, 3000) * SALT_KG,
      carbs: held.carbs * keep + extra(carbs, usual.carbs, 250) * CARB_KG,
      alcohol: held.alcohol * keep + (d.extras?.alcoholG ?? 0) * ALCOHOL_KG,
    };
  };
  const nowHours = clamp((nowMs - acreStartOfDay(today).getTime()) / HOUR, 0, 24);
  const base: Base[] = [];
  days.forEach((d, i) => {
    const held = i ? { ...base[i - 1] } : noParts();
    base.push(effect(d, held, d.day === today ? nowHours : 24));
  });
  const at = new Map(days.map((d, i) => [d.day, i]));
  const before = (i: number): Parts => (i ? base[i - 1] : noParts());

  /** Estado acumulado até a hora em que a pessoa se pesou naquele dia. */
  const cutAt = (w: WeightEntry): Base | null => {
    const i = at.get(w.day);
    if (i === undefined || !w.at || acreDayHour(w.at).day !== w.day) return null;
    const hours = (Date.parse(w.at) - acreStartOfDay(w.day).getTime()) / HOUR;
    // Madrugada e manhã valem como o peso em jejum do dia.
    return hours > 10 ? effect(days[i], before(i), hours) : null;
  };
  /** O que mudou entre a pesagem `from` e o início do dia `to` (ou agora, com `to` nulo). */
  const between = (from: WeightEntry, to: string | null) => {
    const a = at.get(from.day) as number;
    const b = to === null ? days.length : (at.get(to) as number);
    const cut = cutAt(from);
    const start = cut ?? before(a);
    const end = b > 0 ? (b > a ? base[b - 1] : start) : noParts();
    const slice = base.slice(a, b);
    return {
      days: slice.reduce((t, x) => t + x.span, 0) - (b > a ? (cut?.span ?? 0) : 0),
      logged: slice.filter((x) => x.logged).length,
      unknown: slice.filter((x) => !x.logged).length,
      energy: slice.reduce((t, x) => t + x.energy, 0) - (b > a ? (cut?.energy ?? 0) : 0),
      salt: end.salt - start.salt,
      carbs: end.carbs - start.carbs,
      alcohol: end.alcohol - start.alcohol,
    };
  };
  type Span = ReturnType<typeof between>;
  const water = (s: Span) => s.salt + s.carbs + s.alcohol;
  const change = (s: Span, k: Learned) =>
    s.energy - (k.burnKcal * s.days) / KCAL_PER_KG + k.water * water(s);
  const drift = (s: Span) => (s.days - s.unknown) * 0.05 ** 2 + s.unknown * 0.1 ** 2;

  /* ── Aprender: filtro de Kalman com peso, gasto e retenção ── */
  let x = [weighs[0].kg, START.burnKcal, START.water];
  let P = [
    [SCALE_SD ** 2, 0, 0],
    [0, PRIOR_BURN_SD ** 2, 0],
    [0, 0, PRIOR_WATER_SD ** 2],
  ];
  const checks: Check[] = [];
  const known: Learned[] = [START];
  for (let i = 1; i < weighs.length; i++) {
    const from = weighs[i - 1];
    const to = weighs[i];
    const s = between(from, to.day);
    const k = known[i - 1];
    const F = [1, -s.days / KCAL_PER_KG, water(s)];
    const w = x[0] + s.energy + F[1] * x[1] + F[2] * x[2];
    // P = F·P·Fᵀ + Q, com F diferente da identidade só na primeira linha.
    const row = [0, 1, 2].map((c) => F[0] * P[0][c] + F[1] * P[1][c] + F[2] * P[2][c]);
    const p00 = row[0] * F[0] + row[1] * F[1] + row[2] * F[2] + drift(s);
    const N = [
      [p00, row[1], row[2]],
      [row[1], P[1][1] + 100 * s.days, P[1][2]],
      [row[2], P[2][1], P[2][2] + 0.0004 * s.days],
    ];
    const expected = from.kg + change(s, k);
    const miss = to.kg - w;
    // Salto impossível (erro de digitação, outra balança): recomeça dali sem aprender com ele.
    if (Math.abs(miss) > Math.max(3, from.kg * 0.04) + 0.1 * s.days) {
      x = [to.kg, x[1], x[2]];
      N[0] = [SCALE_SD ** 2, 0, 0];
      N[1][0] = N[2][0] = 0;
      P = N;
      known.push(k);
      continue;
    }
    const S = N[0][0] + SCALE_SD ** 2;
    const K = N.map((r) => r[0] / S);
    x = [w + K[0] * miss, clamp(x[1] + K[1] * miss, -900, 900), clamp(x[2] + K[2] * miss, 0, 2)];
    P = N.map((r, a) => r.map((v, b) => v - K[a] * N[0][b]));
    const after = { burnKcal: x[1], burnSd: Math.sqrt(P[1][1]), water: x[2] };
    known.push(after);
    checks.push({
      day: to.day,
      from: from.day,
      real: to.kg,
      expected,
      error: to.kg - expected,
      naive: to.kg - from.kg,
      days: s.days,
      logged: s.logged,
      after,
    });
  }
  const learned = known[known.length - 1];

  /* ── Refazer as curvas passadas com o que foi aprendido ── */
  const points: LivePoint[] = [];
  const spread = (s: Span, k: Learned) =>
    Math.sqrt(
      0.25 ** 2 +
        ((k.burnSd * s.days) / KCAL_PER_KG) ** 2 +
        drift(s) +
        (0.35 * Math.abs(water(s))) ** 2,
    );
  for (let i = 0; i < weighs.length - 1; i++) {
    const from = weighs[i];
    const to = weighs[i + 1];
    const a = at.get(from.day) as number;
    const b = at.get(to.day) as number;
    const residual = to.kg - from.kg - change(between(from, to.day), learned);
    for (let j = a; j < b; j++) {
      const s = between(from, days[j].day);
      const t = (j - a) / (b - a);
      const kg = j === a ? from.kg : from.kg + change(s, learned) + residual * t;
      // Entre duas pesagens a dúvida é maior no meio e some nas pontas.
      const sd = j === a ? 0 : spread(s, learned) * 2 * Math.sqrt(t * (1 - t));
      points.push({
        day: days[j].day,
        kg,
        before: j === a ? null : from.kg + change(s, known[i]),
        real: j === a ? from.kg : null,
        lo: kg - sd,
        hi: kg + sd,
      });
    }
  }
  const a = at.get(anchor.day) as number;
  for (let j = a; j < days.length; j++) {
    const s = between(anchor, days[j].day);
    const kg = j === a ? anchor.kg : anchor.kg + change(s, learned);
    const sd = j === a ? 0 : spread(s, learned);
    points.push({
      day: days[j].day,
      kg,
      before: null,
      real: j === a ? anchor.kg : null,
      lo: kg - sd,
      hi: kg + sd,
    });
  }
  // O valor que o sistema esperava no dia da pesagem fica no próprio ponto dela.
  for (const c of checks) {
    const p = points.find((q) => q.day === c.day);
    if (p) p.before = c.expected;
  }

  /* ── Agora ── */
  const s = between(anchor, null);
  const kg = anchor.kg + change(s, learned);
  const sd = spread(s, learned);
  const parts: Parts = {
    energy: s.energy - (learned.burnKcal * s.days) / KCAL_PER_KG,
    salt: s.salt * learned.water,
    carbs: s.carbs * learned.water,
    alcohol: s.alcohol * learned.water,
  };
  const day = days[days.length - 1];
  const dawn = acreStartOfDay(today).getTime();
  const weighedAt =
    anchor.day === today && anchor.at && acreDayHour(anchor.at).day === today
      ? Date.parse(anchor.at)
      : dawn;
  const since = <T extends { at: string }>(list: T[]) =>
    list.filter((e) => Date.parse(e.at) >= weighedAt && Date.parse(e.at) <= nowMs);
  const hours = Math.max(0, nowMs - weighedAt) / HOUR;
  const inside = {
    food:
      since(day.foods)
        .filter((f) => f.source !== "Bebida")
        .reduce((t, f) => t + (f.grams ?? f.kcal / 1.5), 0) / 1000,
    drinks: since(day.water).reduce((t, w) => t + w.ml, 0) / 1000,
    urine:
      since(day.extras?.urineLog ?? []).reduce(
        (t, u) => t + urineMl({ t: 0, ml: u.ml ?? null, volume: u.volume }),
        0,
      ) / 1000,
    sweat: weighedAt === dawn ? (day.activityMinutes * SWEAT_ML_PER_MIN) / 1000 : 0,
    breath: (insensibleMlPerHour(anchor.kg) * hours) / 1000,
  };
  const net = inside.food + inside.drinks - inside.urine - inside.sweat - inside.breath;
  const recent = checks.slice(-5);
  const burnPerDay = rest + mean(days.slice(-14).map(move)) + learned.burnKcal;
  const delta = kg - anchor.kg;
  return {
    anchor,
    anchorDays: days.length - 1 - a,
    kg,
    lo: kg - sd,
    hi: kg + sd,
    delta,
    trend: Math.abs(delta) < 0.15 ? "estavel" : delta > 0 ? "subiu" : "baixou",
    scaleKg: kg + clamp(net, -3, 5),
    inside,
    parts,
    points,
    effects: base.map((b, i) => ({
      day: b.day,
      kcal: b.kcal,
      burn: b.burn + learned.burnKcal * b.span,
      logged: b.logged,
      energy: b.energy - (learned.burnKcal * b.span) / KCAL_PER_KG,
      salt: (b.salt - before(i).salt) * learned.water,
      carbs: (b.carbs - before(i).carbs) * learned.water,
      alcohol: (b.alcohol - before(i).alcohol) * learned.water,
    })),
    checks,
    learned,
    error: recent.length ? mean(recent.map((c) => Math.abs(c.error))) : null,
    stage: checks.length < 2 ? "comecando" : checks.length < 6 ? "aprendendo" : "ajustado",
    burnPerDay,
    restPerDay: rest + learned.burnKcal,
    usualKcal: usual.kcal,
    weekly: usual.kcal === null ? null : ((usual.kcal - burnPerDay) * 7) / KCAL_PER_KG,
    loggedDays: full.length,
  };
}

export const bodyLiveStart = (today: string) => acreAddDays(today, 1 - HISTORY_DAYS);
