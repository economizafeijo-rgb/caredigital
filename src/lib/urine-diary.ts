import { acreAddDays, acreDateKey } from "./acre-time";
import type { UrinationLog } from "./urination";

export const H1 = 3_600_000;
export const DAY = 86_400_000;
export type Sip = { at: string; ml: number };
export type Trip = {
  id: string;
  t: number;
  /** Dia no horário do Acre (AAAA-MM-DD). */
  day: string;
  ml: number | null;
  /** Milissegundos desde a ida anterior, mesmo que tenha sido no dia anterior. */
  gap: number | null;
  night: boolean;
  log: UrinationLog;
};

export const dayStart = (day: string) => Date.parse(`${day}T00:00:00-05:00`);
/** Hora do dia no Acre, com fração (13,5 = 13h30). */
export const hourAt = (t: number) => (t - dayStart(acreDateKey(t))) / H1;
export const isNight = (t: number) => {
  const h = hourAt(t);
  return h >= 22 || h < 6;
};
export const gapText = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};

/** Registros em ordem, com o intervalo desde a ida anterior. */
export function toTrips(logs: UrinationLog[]): Trip[] {
  const list = logs
    .map((log) => ({ log, t: Date.parse(log.at) }))
    .filter((x) => Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t);
  return list.map(({ log, t }, i) => ({
    id: log.id,
    t,
    day: acreDateKey(t),
    ml: log.ml && Number(log.ml) > 0 ? Number(log.ml) : null,
    gap: i ? t - list[i - 1].t : null,
    night: isNight(t),
    log,
  }));
}

/** Os `n` dias que terminam em `end`, do mais antigo para o mais novo. */
export const daysUntil = (end: string, n: number) =>
  Array.from({ length: n }, (_, i) => acreAddDays(end, i - n + 1));

/** Horas mostradas no gráfico do dia: as que têm registro, com folga e pelo menos 8 horas. */
export function hourWindow(hours: number[], now: number | null): [number, number] {
  const all = now === null ? hours : [...hours, now];
  if (!all.length) return [6, 22];
  let a = Math.max(0, Math.floor(Math.min(...all)) - 1);
  let b = Math.min(24, Math.ceil(Math.max(...all)) + 1);
  if (b - a < 8) {
    a = Math.max(0, Math.min(a, Math.floor((a + b) / 2 - 4)));
    b = Math.min(24, a + 8);
    a = b - 8;
  }
  return [a, b];
}

/** Afasta marcas vizinhas para não se sobreporem, cada uma o mais perto possível do lugar certo. */
export function spread(xs: number[], size: number, min: number, max: number): number[] {
  const step = xs.length > 1 ? Math.min(size, (max - min) / (xs.length - 1)) : size;
  const out = [...xs];
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], i ? out[i - 1] + step : min, min);
  for (let i = out.length - 1; i >= 0; i--)
    out[i] = Math.min(out[i], i < out.length - 1 ? out[i + 1] - step : max, max);
  return out.map((x) => Math.max(min, x));
}

export function niceMax(v: number) {
  if (v <= 100) return 100;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8].find((s) => m <= s) ?? 10) * p;
}

/** Costume dos dias anteriores a `today`: idas por dia, até esta hora do dia e durante a noite. */
export function usualDay(trips: Trip[], today: string, hour: number) {
  const past = trips.filter((t) => t.day < today);
  const days = new Set(past.map((t) => t.day)).size;
  if (days < 3) return null;
  const per = (l: Trip[]) => l.length / days;
  return {
    days,
    perDay: per(past),
    byNow: per(past.filter((t) => hourAt(t.t) <= hour)),
    night: per(past.filter((t) => t.night)),
  };
}

/**
 * Quanto já se acumulou, em média, até cada hora (0 a 24) nos dias anteriores a `today`.
 * Em ml só entram os dias em que toda ida tem o volume, para não puxar a média para baixo.
 */
export function usualCurve(trips: Trip[], today: string, unit: "idas" | "ml"): number[] | null {
  const past = new Map<string, Trip[]>();
  for (const t of trips) if (t.day < today) past.set(t.day, [...(past.get(t.day) ?? []), t]);
  const days = [...past.values()].filter((l) => unit === "idas" || l.every((t) => t.ml !== null));
  if (days.length < 3) return null;
  return Array.from({ length: 25 }, (_, h) => {
    const sum = days
      .flat()
      .filter((t) => hourAt(t.t) <= h)
      .reduce((a, t) => a + (unit === "ml" ? t.ml! : 1), 0);
    return sum / days.length;
  });
}

/**
 * Hora provável da próxima ida: última ida mais o intervalo típico (mediana, sem contar o sono).
 * Precisa de 5 intervalos para não chutar.
 */
export function nextTrip(trips: Trip[], now: number) {
  const last = trips[trips.length - 1];
  const gaps = trips
    .map((t) => t.gap)
    .filter((g): g is number => g !== null && g > 0 && g < 8 * H1)
    .sort((a, b) => a - b);
  if (!last || gaps.length < 5 || now - last.t > 8 * H1) return null;
  const typical = gaps[Math.floor(gaps.length / 2)];
  return {
    last: last.t,
    typical,
    at: last.t + typical,
    progress: Math.min(1, Math.max(0, (now - last.t) / typical)),
    late: now > last.t + typical,
  };
}
