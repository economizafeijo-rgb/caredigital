import { acreStartOfDay } from "./acre-time";
import type { BodyLive } from "./body-live";
import type { DayMetrics } from "./day-metrics";

const DAY = 86_400_000;
/** 7.700 kcal ≈ 1 kg de tecido: 7,7 kcal por grama. */
const KCAL_PER_G = 7.7;
/** Abaixo disso o dia está em equilíbrio: é menos que o erro da própria conta. */
const EVEN_G = 15;

export type PulseState = "ganhando" | "perdendo" | "estavel";
export type PulseFood = { id: string; at: number; name: string; kcal: number; grams: number };
export type Pulse = {
  /** Instante da leitura. */
  at: number;
  kg: number;
  lo: number;
  hi: number;
  eaten: number;
  burned: number;
  /** Comido menos gasto hoje, em gramas de peso. */
  grams: number;
  state: PulseState;
  /** Falso quando faltam registros e a conta usa a média da pessoa. */
  logged: boolean;
  burnPerMin: number;
  foods: PulseFood[];
  /** Como o dia deve fechar mantendo o costume (gramas). */
  end: number;
};

export const pulseState = (grams: number): PulseState =>
  Math.abs(grams) < EVEN_G ? "estavel" : grams > 0 ? "ganhando" : "perdendo";
/** Minutos que o corpo leva para gastar essas calorias. */
export const minutesToBurn = (kcal: number, burnPerMin: number) =>
  Math.round(kcal / Math.max(0.3, burnPerMin));

/** Parte da comida do dia já feita em média: refeições vão das 6 h às 21 h. */
const eatenShare = (part: number) => Math.max(0, Math.min(1, (part * 24 - 6) / 15));

/**
 * Leva a última conta até `now`. O corpo gasta a cada segundo mesmo sem nada registrado;
 * sem registros suficientes, a comida também segue a média da pessoa.
 */
export function weightPulse(
  live: BodyLive,
  day: Pick<DayMetrics, "foods" | "day">,
  computedAt: number,
  now: number,
): Pulse | null {
  const today = live.effects.at(-1);
  if (!today || today.day !== day.day) return null;
  const from = acreStartOfDay(day.day).getTime();
  const at = Math.min(Math.max(now, computedAt), from + DAY);
  const run = (at - computedAt) / DAY;
  const usual = live.usualKcal ?? live.restPerDay;
  const eaten = today.kcal + (today.logged ? 0 : usual * run);
  const burned = today.burn + live.restPerDay * run;
  const grams = (eaten - burned) / KCAL_PER_G;
  const drift = (grams - (today.kcal - today.burn) / KCAL_PER_G) / 1000;
  const part = (at - from) / DAY;
  const left = today.logged ? usual * (1 - eatenShare(part)) : usual * (1 - part);
  return {
    at,
    kg: live.kg + drift,
    lo: live.lo + drift,
    hi: live.hi + drift,
    eaten,
    burned,
    grams,
    state: pulseState(grams),
    logged: today.logged,
    burnPerMin: live.restPerDay / 1440,
    foods: day.foods
      .map((f, i) => ({
        id: `${f.at}|${i}`,
        at: Date.parse(f.at),
        name: f.label,
        kcal: f.kcal,
        grams: f.kcal / KCAL_PER_G,
      }))
      .filter((f) => f.at <= at && f.kcal > 0)
      .sort((a, b) => a.at - b.at),
    end: (eaten + left - burned - live.restPerDay * (1 - part)) / KCAL_PER_G,
  };
}

/** Saldo em gramas ao longo do dia: sobe em cada refeição e desce enquanto o corpo gasta. */
export function pulseCurve(p: Pulse, from: number): { t: number; g: number }[] {
  const span = Math.max(1, p.at - from);
  const spent = (t: number) => ((p.burned / KCAL_PER_G) * (t - from)) / span;
  if (!p.logged)
    return [
      { t: from, g: 0 },
      { t: p.at, g: p.grams },
    ];
  const out = [{ t: from, g: 0 }];
  let got = 0;
  for (const f of p.foods) {
    const t = Math.max(from, f.at);
    out.push({ t, g: got - spent(t) });
    got += f.grams;
    out.push({ t, g: got - spent(t) });
  }
  out.push({ t: p.at, g: p.grams });
  return out;
}
