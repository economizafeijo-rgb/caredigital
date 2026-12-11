/**
 * Sono fora do bloco principal da noite.
 * - "back": voltou a dormir pouco depois de acordar (até 3 h depois e antes das 13h). Soma na noite.
 * - "nap": cochilo em outro horário (sesta, após o almoço, fim de tarde). Conta no total do dia.
 * Faixas de orientação: Mayo Clinic (20–30 min, início da tarde, evitar após 15h),
 * NIOSH/CDC (inércia do sono após ~30–60 min) e metanálises de coorte
 * (cochilos habituais ≥ 60 min associados a maior risco cardiovascular e de mortalidade).
 */
export type SegmentKind = "back" | "nap";
export type SleepSegment = {
  id: string;
  kind: SegmentKind;
  sleep_date: string;
  start_at: string;
  end_at: string;
  notes: string | null;
};
type Night = { sleep_date: string; bed_at: string; wake_at: string; notes?: string | null };

/** Tempo acordado durante a noite, guardado ao fim das observações: "[acordado: 30 min]". */
const AWAKE = /\s*\[acordado: (\d{1,3}) min\]\s*$/;
export const awakeMinutes = (notes: string | null | undefined) =>
  Number(notes?.match(AWAKE)?.[1] ?? 0);
export const stripAwake = (notes: string | null | undefined) =>
  (notes ?? "").replace(AWAKE, "").trim();
export const withAwake = (notes: string | null, minutes: number) => {
  const rest = stripAwake(notes);
  if (!(minutes > 0)) return rest || null;
  return `${rest} [acordado: ${Math.min(600, Math.round(minutes))} min]`.trim();
};

const ACRE = 5 * 3_600_000;
export const BACK_WINDOW_H = 3;
/** Hora do dia (0–24, decimal) no horário do Acre. */
export const acreHour = (ms: number) => {
  const d = new Date(ms - ACRE);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
};
export const acreKey = (ms: number) => new Date(ms - ACRE).toISOString().slice(0, 10);
export const segMinutes = (s: Pick<SleepSegment, "start_at" | "end_at">) =>
  Math.round((Date.parse(s.end_at) - Date.parse(s.start_at)) / 60_000);

/** Noite da qual este sono é continuação, se houver. */
export function nightBefore(startMs: number, nights: Night[]): Night | null {
  let best: Night | null = null;
  for (const n of nights) {
    const w = Date.parse(n.wake_at);
    const gap = startMs - w;
    if (gap >= 0 && gap <= BACK_WINDOW_H * 3_600_000 && acreHour(startMs) < 13)
      if (!best || w > Date.parse(best.wake_at)) best = n;
  }
  return best;
}

/** Sugestão automática: volta a dormir se começou até 3 h depois de acordar (antes das 13h); senão, cochilo. */
export function classifySegment(startMs: number, nights: Night[]): SegmentKind {
  return nightBefore(startMs, nights) ? "back" : "nap";
}

/** Dia ao qual o sono pertence: a noite que ele continua, ou o dia (Acre) em que terminou. */
export function segmentDay(kind: SegmentKind, startMs: number, endMs: number, nights: Night[]) {
  if (kind === "back") {
    const n = nightBefore(startMs, nights);
    if (n) return n.sleep_date;
  }
  return acreKey(endMs);
}

/** Choque com a noite ou com outro registro (tolerância de 1 min). */
export function overlaps(
  startMs: number,
  endMs: number,
  nights: Night[],
  segments: SleepSegment[],
  ignoreId?: string,
) {
  const hit = (a: number, b: number) => startMs < b - 60_000 && endMs > a + 60_000;
  return (
    nights.some((n) => hit(Date.parse(n.bed_at), Date.parse(n.wake_at))) ||
    segments.some((s) => s.id !== ignoreId && hit(Date.parse(s.start_at), Date.parse(s.end_at)))
  );
}

export type DayTotals = {
  main: number;
  back: number;
  naps: number;
  night: number;
  total: number;
  backCount: number;
  napCount: number;
};
/** Horas do dia: noite principal, volta a dormir (soma na noite) e cochilos (somam no total de 24 h). */
export function dayTotals(
  night: Night | undefined,
  segments: SleepSegment[],
  day: string,
): DayTotals {
  const main = night
    ? Math.max(
        0,
        (Date.parse(night.wake_at) - Date.parse(night.bed_at)) / 3_600_000 -
          awakeMinutes(night.notes) / 60,
      )
    : 0;
  const mine = segments.filter((s) => s.sleep_date === day);
  const sum = (k: SegmentKind) =>
    mine.filter((s) => s.kind === k).reduce((a, s) => a + segMinutes(s) / 60, 0);
  const back = sum("back"),
    naps = sum("nap");
  return {
    main,
    back,
    naps,
    night: main + back,
    total: main + back + naps,
    backCount: mine.filter((s) => s.kind === "back").length,
    napCount: mine.filter((s) => s.kind === "nap").length,
  };
}

export type Advice = { tone: "ok" | "warn" | "alert"; title: string; text: string };
/** Orientação para um registro, com base na duração e no horário. */
export function segmentAdvice(
  s: Pick<SleepSegment, "kind" | "start_at" | "end_at">,
  gapMin?: number,
): Advice {
  const min = segMinutes(s);
  const h = acreHour(Date.parse(s.start_at));
  if (s.kind === "back") {
    if (gapMin !== undefined && gapMin <= 30)
      return {
        tone: "ok",
        title: "Despertar breve",
        text: "Acordou e voltou a dormir em pouco tempo: conta como parte da mesma noite.",
      };
    return {
      tone: "warn",
      title: "Sono em duas partes",
      text: "Ficar acordado por um tempo e voltar a dormir fragmenta o sono. Se acontecer com frequência, mantenha horário fixo para acordar e evite telas nesse intervalo.",
    };
  }
  if (min > 60)
    return {
      tone: "alert",
      title: "Cochilo longo",
      text: "Cochilos acima de 60 min, quando habituais, aparecem associados a maior risco cardiovascular em estudos. Se precisar disso com frequência, vale conversar com o médico.",
    };
  if (h >= 15)
    return {
      tone: "warn",
      title: "Cochilo tardio",
      text: "Depois das 15h o cochilo tende a atrasar o sono da noite. Prefira o início da tarde.",
    };
  if (min > 30)
    return {
      tone: "warn",
      title: "Pode deixar grogue",
      text: "Entre 30 e 60 min o corpo entra em sono profundo e o despertar costuma vir com lentidão. O ideal é 10 a 30 min.",
    };
  return {
    tone: "ok",
    title: "Cochilo na medida",
    text: "Curto e no início da tarde: melhora alerta e humor sem atrapalhar a noite.",
  };
}

export type NapStats = { count: number; days: number; avgMin: number; late: number; long: number };
export function napStats(segments: SleepSegment[], since: string): NapStats {
  const naps = segments.filter((s) => s.kind === "nap" && s.sleep_date >= since);
  const mins = naps.map(segMinutes);
  return {
    count: naps.length,
    days: new Set(naps.map((s) => s.sleep_date)).size,
    avgMin: mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : 0,
    late: naps.filter((s) => acreHour(Date.parse(s.start_at)) >= 15).length,
    long: mins.filter((m) => m > 60).length,
  };
}
