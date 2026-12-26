import { acreStartOfDay } from "./acre-time";
import type { BodyLive } from "./body-live";
import type { DayMetrics } from "./day-metrics";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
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

export type Moment = {
  t: number;
  eaten: number;
  burned: number;
  grams: number;
  foods: PulseFood[];
};
/** Como a balança estava num instante já vivido do dia. */
export function pulseAt(p: Pulse, from: number, t: number): Moment {
  const at = Math.max(from, Math.min(p.at, t));
  const part = (at - from) / Math.max(1, p.at - from);
  const foods = p.foods.filter((f) => f.at <= at);
  const burned = p.burned * part;
  const eaten =
    at === p.at ? p.eaten : p.logged ? foods.reduce((a, f) => a + f.kcal, 0) : p.eaten * part;
  return { t: at, eaten, burned, grams: (eaten - burned) / KCAL_PER_G, foods };
}
/** Entrada e gasto de cada hora do dia, em gramas; horas que não chegaram ficam zeradas. */
export function pulseHours(p: Pulse, from: number) {
  return Array.from({ length: 24 }, (_, h) => {
    const a = pulseAt(p, from, from + h * HOUR);
    const b = pulseAt(p, from, from + (h + 1) * HOUR - 1);
    const past = from + h * HOUR < p.at;
    // A refeição feita no minuto exato da virada entra na hora que começa.
    const foods = p.foods.filter((f) => f.at >= from + h * HOUR && f.at < from + (h + 1) * HOUR);
    const got = p.logged ? foods.reduce((s, f) => s + f.kcal, 0) : b.eaten - a.eaten;
    return {
      h,
      past,
      foods,
      in: past ? got / KCAL_PER_G : 0,
      out: past ? (b.burned - a.burned) / KCAL_PER_G : 0,
    };
  });
}
export type Pace = {
  /** Gramas que o corpo gasta por hora agora, sem comer. */
  perHour: number;
  /** Última refeição e o quanto o corpo já gastou depois dela. */
  last: { food: PulseFood; minutes: number; grams: number } | null;
  /** Saldo positivo: quando empata. Negativo: quantas kcal faltam para empatar. */
  even: { at: number } | { kcal: number };
};
/** O que o tempo está fazendo com o peso neste momento. */
export function pulsePace(p: Pulse): Pace {
  const perMin = p.burnPerMin / KCAL_PER_G;
  const food = p.foods.at(-1);
  const minutes = food ? (p.at - food.at) / 60_000 : 0;
  return {
    perHour: perMin * 60,
    last: food ? { food, minutes, grams: minutes * perMin } : null,
    even:
      p.grams > 0
        ? { at: p.at + (p.grams / perMin) * 60_000 }
        : { kcal: Math.max(0, p.burned - p.eaten) },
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
