import { useMemo } from "react";
import { acreDayHour, longDay } from "@/lib/day-metrics";

type Urine = { at: string; ml?: number | null };
type Tone = "ok" | "warn" | "info";

const nf = (v: number, d = 0) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const TONE: Record<Tone, string> = {
  ok: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  info: "bg-muted text-muted-foreground",
};
const PERIODS = [
  { key: "madrugada", label: "Madrugada", span: "0h–6h", color: "#6366f1" },
  { key: "manha", label: "Manhã", span: "6h–12h", color: "#f59e0b" },
  { key: "tarde", label: "Tarde", span: "12h–18h", color: "#0ea5e9" },
  { key: "noite", label: "Noite", span: "18h–24h", color: "#8b5cf6" },
] as const;

/** Análise da micção no período: frequência, volume, noite e horários, com referências amplas. */
export function UrinationAnalysis({ urine }: { urine: Urine[] }) {
  const a = useMemo(() => {
    if (!urine.length) return null;
    const list = urine
      .map((u) => ({ ...u, t: Date.parse(u.at), ...acreDayHour(u.at) }))
      .sort((x, y) => x.t - y.t);
    const days = new Set(list.map((u) => u.day));
    const perDayCount = new Map<string, number>();
    for (const u of list) perDayCount.set(u.day, (perDayCount.get(u.day) ?? 0) + 1);
    const busiest = [...perDayCount.entries()].sort((x, y) => y[1] - x[1])[0];
    const withMl = list.filter((u) => (u.ml ?? 0) > 0);
    const night = list.filter((u) => u.hour >= 22 || u.hour < 6).length;
    const gaps: number[] = [];
    for (let i = 1; i < list.length; i++) {
      const h = (list[i].t - list[i - 1].t) / 3_600_000;
      if (h > 0 && h < 8) gaps.push(h);
    }
    const band = (h: number) => (h < 6 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3);
    const dist = [0, 0, 0, 0];
    for (const u of list) dist[band(u.hour)]++;
    return {
      n: list.length,
      days: days.size,
      perDay: list.length / days.size,
      avgMl: withMl.length ? withMl.reduce((s, u) => s + (u.ml ?? 0), 0) / withMl.length : null,
      withMl: withMl.length,
      nightPerDay: night / days.size,
      night,
      gap: gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : null,
      busiest,
      dist,
    };
  }, [urine]);

  if (!a)
    return (
      <section className="border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
        Ainda não há idas ao banheiro registradas neste período. Registre pela tela inicial para ver
        a análise.
      </section>
    );

  const freq: { tone: Tone; text: string } =
    a.perDay < 2
      ? {
          tone: "info",
          text: "Abaixo de 2 por dia. Veja se faltam registros ou se bebeu pouco líquido.",
        }
      : a.perDay <= 10
        ? {
            tone: "ok",
            text: "Dentro da faixa ampla de 2 a 10 idas por dia vista em adultos saudáveis.",
          }
        : {
            tone: "warn",
            text: "Acima de 10 por dia. Se for frequente, vale conversar com um profissional.",
          };
  const nightTone: { tone: Tone; text: string } =
    a.nightPerDay >= 2
      ? {
          tone: "warn",
          text: "Duas ou mais idas por noite, com frequência, merecem conversa com um profissional.",
        }
      : a.nightPerDay > 0
        ? { tone: "ok", text: "Até uma ida por noite costuma ser considerada comum." }
        : { tone: "ok", text: "Sem idas registradas durante a noite." };
  const rows: {
    label: string;
    value: string;
    unit?: string;
    tone: Tone;
    badge: string;
    text: string;
  }[] = [
    {
      label: "Idas por dia",
      value: nf(a.perDay, 1),
      unit: "em média",
      tone: freq.tone,
      badge: freq.tone === "ok" ? "Na faixa" : freq.tone === "warn" ? "Atenção" : "Observe",
      text: freq.text,
    },
    {
      label: "Volume por ida",
      value: a.avgMl !== null ? nf(a.avgMl) : "—",
      unit: a.avgMl !== null ? "ml" : undefined,
      tone: "info",
      badge: `${a.withMl} de ${a.n} com volume`,
      text:
        a.avgMl !== null
          ? "Depende de quanto você bebeu. Informe o volume em todas as idas para uma média mais fiel."
          : "Nenhuma ida com volume informado. Informe os ml ao registrar para ver esta média.",
    },
    {
      label: "Intervalo entre idas",
      value: a.gap !== null ? nf(a.gap, 1) : "—",
      unit: a.gap !== null ? "h em média" : undefined,
      tone: "info",
      badge: "Durante o dia",
      text: "Tempo médio entre uma ida e a seguinte, sem contar o sono (intervalos acima de 8 h ficam de fora).",
    },
    {
      label: "Idas à noite",
      value: nf(a.nightPerDay, 1),
      unit: "por noite (22h às 6h)",
      tone: nightTone.tone,
      badge: nightTone.tone === "warn" ? "Atenção" : "Na faixa",
      text: nightTone.text,
    },
  ];
  const total = a.dist.reduce((x, y) => x + y, 0) || 1;
  const top = a.dist.indexOf(Math.max(...a.dist));
  return (
    <section
      aria-label="Análise da micção"
      className="border border-border border-t-2 border-t-sky-500/60 bg-card p-3"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-bold">Análise do período</h3>
        <span className="text-[11px] text-muted-foreground">
          {a.n} {a.n === 1 ? "ida" : "idas"} em {a.days} {a.days === 1 ? "dia" : "dias"} com
          registro
        </span>
      </div>
      <ul className="divide-y divide-border border border-border">
        {rows.map((r) => (
          <li key={r.label} className="grid gap-x-3 gap-y-0.5 px-2.5 py-2 sm:grid-cols-[9rem_1fr]">
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground">{r.label}</p>
              <p className="tabular-nums">
                <b className="text-lg font-extrabold leading-none">{r.value}</b>
                {r.unit && <span className="ml-1 text-[11px] text-muted-foreground">{r.unit}</span>}
              </p>
            </div>
            <div className="min-w-0 self-center">
              <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold ${TONE[r.tone]}`}>
                {r.badge}
              </span>
              <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{r.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <p className="mb-1 text-[11px] font-semibold text-muted-foreground">
          Quando você mais vai ao banheiro
        </p>
        <div
          className="flex h-3 w-full overflow-hidden bg-muted"
          role="img"
          aria-label="Idas por período do dia"
        >
          {PERIODS.map((p, i) =>
            a.dist[i] ? (
              <i
                key={p.key}
                title={`${p.label}: ${a.dist[i]}`}
                style={{ width: `${(a.dist[i] / total) * 100}%`, background: p.color }}
              />
            ) : null,
          )}
        </div>
        <ul className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] sm:grid-cols-4">
          {PERIODS.map((p, i) => (
            <li key={p.key} className="flex items-center gap-1.5">
              <i className="size-2 rounded-full" style={{ background: p.color }} />
              <span className={i === top ? "font-bold" : "text-muted-foreground"}>
                {p.label} {p.span}
              </span>
              <b className="ml-auto tabular-nums">{Math.round((a.dist[i] / total) * 100)}%</b>
            </li>
          ))}
        </ul>
        {a.busiest && a.days > 1 && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Dia com mais idas: {longDay(a.busiest[0])} ({a.busiest[1]}).
          </p>
        )}
      </div>
      {a.days < 3 && (
        <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
          Poucos dias com registro: as médias ficam mais confiáveis com 3 dias ou mais.
        </p>
      )}
      <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
        Referências amplas (2 a 10 idas por dia; até 1 por noite) vêm de estudos com adultos
        saudáveis e da Cleveland Clinic. É um acompanhamento dos seus registros, não um diagnóstico.
      </p>
    </section>
  );
}
