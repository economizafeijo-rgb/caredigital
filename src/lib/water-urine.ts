import { acreAddDays, acreDateKey } from "./acre-time";

export type Grain = "dia" | "mes" | "ano";
export type Totals = { inMl: number; outMl: number; trips: number; tripsMl: number; days: number };
export type Bucket = { key: string; label: string; inMl: number; outMl: number; trips: number };

export const emptyTotals = (): Totals => ({ inMl: 0, outMl: 0, trips: 0, tripsMl: 0, days: 0 });

type Liquid = { at: string; v: number };
type Urine = { at: string; ml: number | null };

/** Soma por dia (horário do Acre): ingerido, urinado (só idas com volume), idas e idas com volume. */
export function byDay(liquids: Liquid[], urine: Urine[]) {
  const map = new Map<string, Totals>();
  const get = (day: string) => {
    let t = map.get(day);
    if (!t) map.set(day, (t = emptyTotals()));
    return t;
  };
  for (const l of liquids) get(acreDateKey(new Date(l.at))).inMl += l.v || 0;
  for (const u of urine) {
    const t = get(acreDateKey(new Date(u.at)));
    t.trips += 1;
    if ((u.ml ?? 0) > 0) {
      t.outMl += u.ml as number;
      t.tripsMl += 1;
    }
  }
  for (const t of map.values()) t.days = t.inMl > 0 || t.trips > 0 ? 1 : 0;
  return map;
}

/** Totais de todos os dias cujo código começa com o prefixo (mês "2026-12", ano "2026" ou dia inteiro). */
export function sumPrefix(days: Map<string, Totals>, prefix: string): Totals {
  const out = emptyTotals();
  for (const [k, t] of days) {
    if (!k.startsWith(prefix)) continue;
    out.inMl += t.inMl;
    out.outMl += t.outMl;
    out.trips += t.trips;
    out.tripsMl += t.tripsMl;
    out.days += t.days;
  }
  return out;
}

export const periodKey = (day: string, g: Grain) =>
  g === "dia" ? day : g === "mes" ? day.slice(0, 7) : day.slice(0, 4);

export function shiftPeriod(key: string, g: Grain, n: number): string {
  if (g === "dia") return acreAddDays(key, n);
  if (g === "mes") {
    const d = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1 + n, 1));
    return d.toISOString().slice(0, 7);
  }
  return String(Number(key) + n);
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS_LONG = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
export function periodLabel(key: string, g: Grain, long = false): string {
  if (g === "dia") return `${key.slice(8)}/${key.slice(5, 7)}/${key.slice(0, 4)}`;
  if (g === "mes")
    return long
      ? `${MONTHS_LONG[Number(key.slice(5, 7)) - 1]} de ${key.slice(0, 4)}`
      : `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`;
  return key;
}

/** Colunas do gráfico: 24 horas (dia), dias do mês (mês) ou 12 meses (ano). */
export function buckets(
  g: Grain,
  key: string,
  days: Map<string, Totals>,
  hourly: { in: number[]; out: number[]; trips: number[] },
): Bucket[] {
  if (g === "dia")
    return Array.from({ length: 24 }, (_, h) => ({
      key: String(h),
      label: `${h}h`,
      inMl: hourly.in[h] ?? 0,
      outMl: hourly.out[h] ?? 0,
      trips: hourly.trips[h] ?? 0,
    }));
  if (g === "mes") {
    const n = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate();
    return Array.from({ length: n }, (_, i) => {
      const day = `${key}-${String(i + 1).padStart(2, "0")}`;
      const t = days.get(day) ?? emptyTotals();
      return { key: day, label: String(i + 1), inMl: t.inMl, outMl: t.outMl, trips: t.trips };
    });
  }
  return Array.from({ length: 12 }, (_, i) => {
    const m = `${key}-${String(i + 1).padStart(2, "0")}`;
    const t = sumPrefix(days, m);
    return { key: m, label: MONTHS[i], inMl: t.inMl, outMl: t.outMl, trips: t.trips };
  });
}

export function hourlyOfDay(day: string, liquids: Liquid[], urine: Urine[]) {
  const out = { in: Array(24).fill(0), out: Array(24).fill(0), trips: Array(24).fill(0) };
  const hourOf = (at: string) =>
    Number(
      new Date(at).toLocaleString("en-GB", {
        timeZone: "America/Rio_Branco",
        hour: "2-digit",
        hour12: false,
      }),
    ) % 24;
  for (const l of liquids)
    if (acreDateKey(new Date(l.at)) === day) out.in[hourOf(l.at)] += l.v || 0;
  for (const u of urine)
    if (acreDateKey(new Date(u.at)) === day) {
      const h = hourOf(u.at);
      out.trips[h] += 1;
      out.out[h] += u.ml ?? 0;
    }
  return out;
}

/** Períodos com algum registro, do mais recente ao mais antigo (histórico para comparar). */
export function history(days: Map<string, Totals>, g: Grain, limit: number) {
  const keys = new Set<string>();
  for (const [d, t] of days) if (t.days) keys.add(periodKey(d, g));
  return [...keys]
    .sort()
    .reverse()
    .slice(0, limit)
    .map((k) => ({ key: k, t: sumPrefix(days, k) }));
}

export type Finding = { tone: "ok" | "warn" | "info"; text: string };

/** Leitura do período: relação entre o que entrou e o que saiu, com referências amplas (não é diagnóstico). */
export function analyze(t: Totals, g: Grain): Finding[] {
  if (!t.inMl && !t.trips) return [{ tone: "info", text: "Sem registros neste período." }];
  const out: Finding[] = [];
  const perDay = (v: number) => (g === "dia" || !t.days ? v : v / t.days);
  const coverage = t.trips ? t.tripsMl / t.trips : 0;
  if (!t.inMl)
    out.push({
      tone: "info",
      text: "Há idas ao banheiro, mas nenhum líquido registrado: sem isso não dá para comparar.",
    });
  else if (!t.trips)
    out.push({
      tone: "info",
      text: "Há líquidos registrados, mas nenhuma ida ao banheiro: confira se faltou registrar.",
    });
  if (t.inMl && t.trips) {
    if (coverage < 0.5)
      out.push({
        tone: "warn",
        text: `Só ${t.tripsMl} de ${t.trips} idas têm volume informado. O total urinado está subestimado; informe os ml nas próximas idas para a comparação ficar fiel.`,
      });
    const ratio = t.outMl / t.inMl;
    const pct = Math.round(ratio * 100);
    if (coverage >= 0.5) {
      if (ratio < 0.35)
        out.push({
          tone: "warn",
          text: `Saiu ${pct}% do que entrou. Pouco: pode ser calor e suor, volumes não informados ou pouca eliminação. Urina escura, inchaço ou muito pouco volume pedem conversa com a equipe.`,
        });
      else if (ratio <= 0.85)
        out.push({
          tone: "ok",
          text: `Saiu ${pct}% do que entrou. Esperado: parte da água sai por suor, respiração e fezes, e a comida também traz água.`,
        });
      else if (ratio <= 1.05)
        out.push({
          tone: "info",
          text: `Saiu ${pct}% do que entrou. Quase tudo foi eliminado; se persistir por dias, vale beber um pouco mais.`,
        });
      else
        out.push({
          tone: "warn",
          text: `Saiu ${pct}% do que entrou, mais do que bebeu. Pode haver líquido sem registro ou efeito diurético (cafeína, álcool). Reponha a diferença.`,
        });
    }
    const perLiter = t.trips / (t.inMl / 1000);
    if (g === "dia" && t.inMl >= 500)
      out.push({
        tone: perLiter > 6 ? "warn" : "info",
        text: `${perLiter.toFixed(1).replace(".", ",")} idas por litro bebido${perLiter > 6 ? ": frequência alta para o volume" : ""}.`,
      });
  }
  if (g !== "dia" && t.days)
    out.push({
      tone: "info",
      text: `Média por dia com registro: ${Math.round(perDay(t.inMl))} ml entrando, ${Math.round(perDay(t.outMl))} ml saindo e ${(t.trips / t.days).toFixed(1).replace(".", ",")} idas (${t.days} ${t.days === 1 ? "dia" : "dias"}).`,
    });
  return out;
}
