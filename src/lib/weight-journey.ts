/** Contas da tela Peso e evolução: IMC, tendência, caminho até a meta e simulação. */

const DAY = 86_400_000;
const noon = (key: string) => Date.parse(key + "T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type Weighing = { id: string; day: string; kg: number; cm: number };

export const bmiOf = (kg: number, cm: number) => kg / (cm / 100) ** 2;

export const BMI_BANDS = [
  { from: 0, to: 18.5, label: "Abaixo do peso", range: "menos de 18,5", color: "#38bdf8" },
  { from: 18.5, to: 25, label: "Peso adequado", range: "18,5 a 24,9", color: "#10b981" },
  { from: 25, to: 30, label: "Sobrepeso", range: "25 a 29,9", color: "#f59e0b" },
  { from: 30, to: 35, label: "Obesidade grau I", range: "30 a 34,9", color: "#f97316" },
  { from: 35, to: 40, label: "Obesidade grau II", range: "35 a 39,9", color: "#ef4444" },
  { from: 40, to: Infinity, label: "Obesidade grau III", range: "40 ou mais", color: "#b91c1c" },
];

export function bmiCategory(bmi: number): { label: string; color: string } {
  const band = BMI_BANDS.find((b) => bmi < b.to)!;
  return { label: band.label, color: band.color };
}

/** Média móvel simples dos últimos `size` registros. */
export function movingAverage(values: number[], size = 7): number[] {
  return values.map((_, index) => {
    const slice = values.slice(Math.max(0, index - size + 1), index + 1);
    return slice.reduce((total, value) => total + value, 0) / slice.length;
  });
}

/** Tendência por regressão linear: kg por semana (negativo = perdendo peso). */
export function weeklyTrend(points: { day: string; weight: number }[]): number | null {
  if (points.length < 3) return null;
  const xs = points.map((p) => noon(p.day) / DAY),
    ys = points.map((p) => p.weight);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length,
    my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (den === 0) return null;
  return (xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den) * 7;
}

/** Ritmo das últimas seis semanas (ou das seis últimas medidas, se houver poucas). */
export function recentTrend(points: Weighing[]): number | null {
  const last = points.at(-1);
  if (!last) return null;
  const since = iso(noon(last.day) - 42 * DAY);
  const recent = points.filter((p) => p.day >= since);
  return weeklyTrend(
    (recent.length >= 3 ? recent : points.slice(-6)).map((p) => ({ day: p.day, weight: p.kg })),
  );
}

/** Data estimada para atingir a meta mantendo o ritmo atual; null se o ritmo não leva à meta. */
export function goalDate(
  current: number,
  target: number,
  perWeek: number | null,
  from = new Date(),
): string | null {
  if (perWeek === null || Math.abs(perWeek) < 0.05) return null;
  const weeks = (target - current) / perWeek;
  if (weeks <= 0 || weeks > 156) return null;
  return iso(from.getTime() + weeks * 7 * DAY);
}

export type Milestone = { kg: number; at: number; reached: string | null };
export type Journey = {
  start: number;
  now: number;
  target: number;
  /** 0 a 100. */
  pct: number;
  left: number;
  done: boolean;
  milestones: Milestone[];
};

/** Caminho do primeiro registro até a meta, dividido em quatro etapas com o dia em que cada uma foi alcançada. */
export function weightJourney(points: Weighing[], target: number | null): Journey | null {
  const first = points[0],
    last = points.at(-1);
  if (!first || !last || !target) return null;
  const total = target - first.kg;
  const left = Math.abs(target - last.kg);
  const down = total < 0;
  // Já começou na meta: não há caminho a percorrer, só manter.
  const flat = Math.abs(total) < 0.1;
  const done = flat ? left < 1 : down ? last.kg <= target + 0.05 : last.kg >= target - 0.05;
  const pct = flat
    ? done
      ? 100
      : 0
    : Math.min(100, Math.max(0, ((last.kg - first.kg) / total) * 100));
  const milestones = flat
    ? []
    : [0.25, 0.5, 0.75, 1].map((f) => {
        const kg = Number((first.kg + total * f).toFixed(1));
        const hit = points.find((p) => (down ? p.kg <= kg + 0.001 : p.kg >= kg - 0.001));
        return { kg, at: f * 100, reached: hit?.day ?? null };
      });
  return { start: first.kg, now: last.kg, target, pct, left, done, milestones };
}

/** Uma medida por semana (a última), para o gráfico não virar um código de barras. */
export function lastOfWeek(points: Weighing[]): Weighing[] {
  const byWeek = new Map<number, Weighing>();
  for (const p of points) byWeek.set(Math.floor((noon(p.day) / DAY + 3) / 7), p);
  return [...byWeek.values()];
}

/** Quanto o peso mudou em cada mês: do último registro do mês anterior ao último do mês. */
export function monthlyChange(points: Weighing[]) {
  const last = new Map<string, Weighing>();
  for (const p of points) last.set(p.day.slice(0, 7), p);
  const months = [...last.values()];
  return months.map((p, i) => {
    const month = p.day.slice(0, 7);
    const from = i ? months[i - 1] : points.find((x) => x.day.startsWith(month))!;
    return {
      month,
      day: p.day,
      from: from.kg,
      to: p.kg,
      delta: Number((p.kg - from.kg).toFixed(2)),
      count: points.filter((x) => x.day.startsWith(month)).length,
    };
  });
}

/**
 * Diferença média de cada dia da semana (0 = domingo) para a média das pesagens vizinhas, antes e
 * depois em igual número: assim quem está perdendo peso não aparece "abaixo" todos os dias.
 */
export function weekdayPattern(points: Weighing[]) {
  const diffOf = points.map((p, i) => {
    const k = Math.min(3, i, points.length - 1 - i);
    if (!k) return null;
    const near = points.slice(i - k, i + k + 1);
    return p.kg - near.reduce((s, x) => s + x.kg, 0) / near.length;
  });
  return Array.from({ length: 7 }, (_, weekday) => {
    const diffs = points.flatMap((p, i) =>
      new Date(noon(p.day)).getUTCDay() === weekday && diffOf[i] !== null ? [diffOf[i]!] : [],
    );
    return {
      weekday,
      count: diffs.length,
      diff: diffs.length
        ? Number((diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(2))
        : null,
    };
  });
}

/** Últimas `weeks` semanas, da mais antiga à atual, com os dias em que houve pesagem. */
export function weighingCalendar(points: Weighing[], today: string, weeks = 12) {
  const days = new Set(points.map((p) => p.day));
  const end = noon(today);
  const monday = end - ((new Date(end).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = iso(monday - (weeks - 1 - w) * 7 * DAY + d * DAY);
      return { day, done: days.has(day), future: day > today };
    }),
  );
}

const KCAL_PER_KG = 7700;

export type Simulation = {
  /** kg por semana usado de fato, com sinal. */
  perWeek: number;
  weeks: number;
  day: string;
  /** Calorias por dia; null sem idade, altura e sexo no perfil. */
  kcal: number | null;
  /** O ritmo pedido exigiria comer menos que o mínimo seguro e foi reduzido. */
  slowed: boolean;
  curve: { day: string; kg: number }[];
};

/** Simula o caminho até a meta com `pace` em fração do peso por semana (0,005 = 0,5%). */
export function simulateGoal(i: {
  kg: number;
  target: number;
  pace: number;
  maintenance: number | null;
  minKcal: number;
  today: string;
}): Simulation | null {
  const diff = i.target - i.kg;
  if (Math.abs(diff) < 0.1) return null;
  const sign = Math.sign(diff);
  let perWeek = Math.min(1, i.kg * i.pace);
  let kcal: number | null = null;
  let slowed = false;
  if (i.maintenance) {
    kcal = i.maintenance + (sign * perWeek * KCAL_PER_KG) / 7;
    if (kcal < i.minKcal) {
      kcal = Math.min(i.minKcal, i.maintenance);
      perWeek = ((i.maintenance - kcal) * 7) / KCAL_PER_KG;
      slowed = true;
      if (perWeek < 0.05) return null;
    }
    kcal = Math.round(kcal / 10) * 10;
  }
  const weeks = Math.ceil(Math.abs(diff) / perWeek);
  const from = noon(i.today);
  const steps = Math.min(weeks, 24);
  return {
    perWeek: sign * perWeek,
    weeks,
    day: iso(from + weeks * 7 * DAY),
    kcal,
    slowed,
    curve: Array.from({ length: steps + 1 }, (_, s) => {
      const w = (weeks * s) / steps;
      const kg = i.kg + (diff * s) / steps;
      return {
        day: iso(from + w * 7 * DAY),
        kg: Number(kg.toFixed(1)),
      };
    }),
  };
}
