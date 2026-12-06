import type { RiskInfo, RiskKey } from "./nutrition-risk";

/** Riscos já calculados de um dia com registros (ver evaluateRisks). */
export type DayRisk = { day: string; risks: RiskInfo[] };
export type HabitTrend = "melhorando" | "piorando" | "estavel";
export type HabitRow = {
  key: RiskKey;
  label: string;
  unit: string;
  limit: number;
  /** Dias com registro no período. */
  days: number;
  /** Dias em que passou do limite (inclui hoje, se já passou). */
  daysOver: number;
  /** Média diária em % do limite, só com dias completos (sem hoje, salvo se for o único). */
  avgPct: number;
  /** Compara a metade recente com a anterior; precisa de pelo menos 6 dias completos. */
  trend: HabitTrend | null;
  /** Alimento que mais contribuiu no período. */
  topSource: string | null;
};

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/** Resume o período por indicador, do mais problemático para o menos. */
export function summarizeHabits(days: DayRisk[], today: string): HabitRow[] {
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const keys = new Map<RiskKey, RiskInfo>();
  for (const d of sorted) for (const r of d.risks) if (!keys.has(r.key)) keys.set(r.key, r);
  const rows: HabitRow[] = [];
  for (const [key, ref] of keys) {
    const perDay = sorted.map((d) => ({ day: d.day, r: d.risks.find((r) => r.key === key) }));
    const have = perDay.filter((p): p is { day: string; r: RiskInfo } => !!p.r);
    if (!have.length) continue;
    const complete = have.filter((p) => p.day !== today);
    const base = complete.length ? complete : have;
    const pcts = complete.map((p) => p.r.pct);
    let trend: HabitTrend | null = null;
    if (pcts.length >= 6) {
      const half = Math.floor(pcts.length / 2);
      const diff = mean(pcts.slice(-half)) - mean(pcts.slice(0, half));
      trend = diff > 0.1 ? "piorando" : diff < -0.1 ? "melhorando" : "estavel";
    }
    const src = new Map<string, { name: string; amount: number }>();
    for (const p of have)
      for (const c of p.r.culprits) {
        const cur = src.get(c.id) ?? { name: c.name, amount: 0 };
        cur.amount += c.amount;
        src.set(c.id, cur);
      }
    const top = [...src.values()].sort((a, b) => b.amount - a.amount)[0];
    rows.push({
      key,
      label: ref.label,
      unit: ref.unit,
      limit: ref.limit,
      days: have.length,
      daysOver: have.filter((p) => p.r.pct >= 1).length,
      avgPct: mean(base.map((p) => p.r.pct)),
      trend,
      topSource: top?.name ?? null,
    });
  }
  return rows.sort((a, b) => b.daysOver / b.days - a.daysOver / a.days || b.avgPct - a.avgPct);
}

/** Frase de orientação para o indicador mais problemático; null quando está tudo em ordem. */
export function habitAdvice(rows: HabitRow[]): string | null {
  const worst = rows.find((r) => r.daysOver >= 2 && r.daysOver / r.days >= 0.4);
  if (!worst) return null;
  const tip: Record<RiskKey, string> = {
    sodium: "Troque embutidos e caldos prontos por temperos naturais e tire o saleiro da mesa.",
    sugar: "Corte refrigerante, suco adoçado e doces; prefira fruta inteira.",
    fat: "Prefira grelhados e cozidos aos fritos.",
    satfat: "Reduza carnes gordas, queijos amarelos e frituras.",
    transfat: "Evite biscoito recheado, margarina e salgadinhos industrializados.",
  };
  const src = worst.topSource ? ` Maior fonte: ${worst.topSource}.` : "";
  return `${worst.label} passou do limite em ${worst.daysOver} de ${worst.days} dias.${src} ${tip[worst.key]}`;
}
