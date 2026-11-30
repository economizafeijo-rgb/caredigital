/**
 * Motor do corpo: junta os registros do dia (bebidas, micção, refeições, cafeína e atividade)
 * em quatro estimativas que mudam ao longo do dia. São modelos simples e educativos, não medições.
 *
 * - Cafeína no corpo: absorção em ~45 min e meia-vida de ~5 h (adultos saudáveis; varia de 2 a 10 h).
 * - Balanço de líquidos: bebeu − urina − suor da atividade − perda natural (pele e respiração).
 * - Balanço de energia: calorias comidas − gasto em repouso (Mifflin-St Jeor) − atividade.
 * - Carboidrato em absorção: cada refeição sobe até ~45 min e some em ~3 h; exercício acelera o uso.
 * Água e micção NÃO tiram gordura nem açúcar do sangue: por isso não entram nessas duas contas.
 */

export const HOUR = 3_600_000;
export const CAFFEINE_HALF_LIFE_H = 5;
/** Meia-vida pessoal (h), ajustada pelo perfil em useHealthLimits. Padrão: 5 h (adulto saudável). */
let personalHalfLife = CAFFEINE_HALF_LIFE_H;
export const setCaffeineHalfLife = (h: number) => {
  if (Number.isFinite(h) && h > 0.5 && h < 30) personalHalfLife = h;
};
export const getCaffeineHalfLife = () => personalHalfLife;
const ABSORB_MIN = 45;

export type Dose = { t: number; mg: number };
export type Drink = { t: number; ml: number };
export type Urine = { t: number; ml: number | null; volume?: string | null };
export type Activity = { t: number; minutes: number };
export type Meal = { t: number; carbs: number; kcal: number };
export type Profile = {
  weightKg: number | null;
  heightCm: number | null;
  age: number | null;
  sex: string | null;
};

/* ------------------------------- cafeína ------------------------------- */

/** mg de cafeína ainda no corpo no instante `at`. */
export function caffeineAt(doses: Dose[], at: number, halfLifeH = personalHalfLife): number {
  let total = 0;
  for (const d of doses) {
    const min = (at - d.t) / 60_000;
    if (min <= 0) continue;
    const absorbed = Math.min(1, min / ABSORB_MIN);
    const elim = Math.pow(0.5, Math.max(0, min - ABSORB_MIN) / 60 / halfLifeH);
    total += d.mg * absorbed * elim;
  }
  return total;
}

/** Primeiro horário a partir de `after` em que a cafeína fica abaixo de `limit` mg (em até 24 h). */
export function caffeineBelowAt(doses: Dose[], limit: number, after: number): number | null {
  for (let t = after; t <= after + 72 * HOUR; t += 10 * 60_000)
    if (caffeineAt(doses, t) < limit) return t;
  return null;
}

/* --------------------------- líquidos do corpo --------------------------- */

/** Volume estimado de uma ida sem ml informado. */
export const URINE_GUESS: Record<string, number> = { pouco: 150, moderado: 300, muito: 450 };
export const urineMl = (u: Urine) =>
  u.ml && u.ml > 0 ? u.ml : (URINE_GUESS[String(u.volume ?? "")] ?? 250);
/** Suor durante exercício moderado: ~0,6 L por hora. */
export const SWEAT_ML_PER_MIN = 10;
/** Perda natural pela pele e respiração: ~0,5 ml por kg por hora (≈ 800 ml/dia em 70 kg). */
export const insensibleMlPerHour = (weightKg: number | null) => 0.5 * (weightKg || 70);

export type FluidPoint = { t: number; intake: number; out: number; balance: number };

export function fluidBalance(
  drinks: Drink[],
  urine: Urine[],
  acts: Activity[],
  weightKg: number | null,
  from: number,
  to: number,
): FluidPoint {
  const intake = drinks.filter((d) => d.t <= to && d.t >= from).reduce((a, d) => a + d.ml, 0);
  const pee = urine.filter((u) => u.t <= to && u.t >= from).reduce((a, u) => a + urineMl(u), 0);
  const sweat = acts
    .filter((a) => a.t <= to && a.t >= from)
    .reduce((a, x) => a + x.minutes * SWEAT_ML_PER_MIN, 0);
  const natural = (insensibleMlPerHour(weightKg) * Math.max(0, to - from)) / HOUR;
  const out = pee + sweat + natural;
  return { t: to, intake, out, balance: intake - out };
}

/* ------------------------------ energia ------------------------------ */

/** Gasto em repouso por dia (Mifflin-St Jeor). Sem perfil completo, usa 1.500 kcal. */
export function restingKcalPerDay(p: Profile): number {
  if (!p.weightKg || !p.heightCm || !p.age) return 1500;
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return Math.round(base + (/^f/i.test(p.sex ?? "") ? -161 : 5));
}
/** Atividade moderada ≈ 5 MET: kcal = 5 × peso × horas. */
export const activityKcal = (a: Activity, weightKg: number | null) =>
  5 * (weightKg || 70) * (a.minutes / 60);

export type EnergyPoint = { t: number; eaten: number; burned: number; balance: number };

export function energyBalance(
  meals: Meal[],
  acts: Activity[],
  p: Profile,
  from: number,
  to: number,
): EnergyPoint {
  const eaten = meals.filter((m) => m.t >= from && m.t <= to).reduce((a, m) => a + m.kcal, 0);
  // Gasto em repouso × 1,2 (atividades leves do dia a dia), proporcional às horas já passadas.
  const resting = ((restingKcalPerDay(p) * 1.2) / 24) * (Math.max(0, to - from) / HOUR);
  const exercise = acts
    .filter((a) => a.t >= from && a.t <= to)
    .reduce((s, a) => s + activityKcal(a, p.weightKg), 0);
  const burned = resting + exercise;
  return { t: to, eaten, burned, balance: eaten - burned };
}

/* ------------------------ carboidrato em absorção ------------------------ */

const RISE_MIN = 45;
const GONE_MIN = 180;

/** Fração da refeição ainda "em circulação" depois de `min` minutos (sobe até 45 min, some em 3 h). */
function mealShape(min: number) {
  if (min <= 0 || min >= GONE_MIN) return 0;
  if (min <= RISE_MIN) return min / RISE_MIN;
  return 1 - (min - RISE_MIN) / (GONE_MIN - RISE_MIN);
}

/**
 * Gramas de carboidrato das refeições ainda em absorção no instante `at`.
 * Minutos de exercício depois da refeição gastam parte desse açúcar (~1 g por minuto, até zerar).
 */
export function carbLoadAt(meals: Meal[], acts: Activity[], at: number): number {
  let total = 0;
  for (const m of meals) {
    const left = m.carbs * mealShape((at - m.t) / 60_000);
    if (left <= 0) continue;
    const used = acts
      .filter((a) => a.t >= m.t && a.t <= at)
      .reduce((s, a) => s + Math.min(a.minutes, (at - a.t) / 60_000), 0);
    total += Math.max(0, left - used);
  }
  return total;
}

/** Série a cada `stepMin` minutos entre `from` e `to`. */
export function series<T>(from: number, to: number, stepMin: number, at: (t: number) => T) {
  const out: { t: number; v: T }[] = [];
  for (let t = from; t <= to; t += stepMin * 60_000) out.push({ t, v: at(t) });
  return out;
}
