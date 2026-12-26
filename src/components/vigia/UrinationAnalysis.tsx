import { useMemo, useState } from "react";
import { acreDayHour, longDay } from "@/lib/day-metrics";

type Urine = { at: string; ml?: number | null };
type Tone = "ok" | "warn" | "info";

const nf = (v: number, d = 0) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const PERIODS = [
  { key: "madrugada", label: "Madrugada", span: "0h–6h", color: "#6366f1" },
  { key: "manha", label: "Manhã", span: "6h–12h", color: "#f59e0b" },
  { key: "tarde", label: "Tarde", span: "12h–18h", color: "#0ea5e9" },
  { key: "noite", label: "Noite", span: "18h–24h", color: "#8b5cf6" },
] as const;

/** Análise da micção no período: frequência, volume, noite e horários, com referências amplas. */
export function UrinationAnalysis({
  urine,
  climate = "",
}: {
  urine: Urine[];
  /** Frase pronta com o clima na hora das idas. */
  climate?: string;
}) {
  const [open, setOpen] = useState(0);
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
      mlRange: withMl.length
        ? [Math.min(...withMl.map((u) => u.ml!)), Math.max(...withMl.map((u) => u.ml!))]
        : null,
      gapRange: gaps.length ? [Math.min(...gaps), Math.max(...gaps)] : null,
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
    meter: MeterProps | null;
  }[] = [
    {
      label: "Idas por dia",
      value: nf(a.perDay, 1),
      tone: freq.tone,
      badge: freq.tone === "ok" ? "Na faixa" : freq.tone === "warn" ? "Atenção" : "Observe",
      text: freq.text,
      meter: { max: Math.max(14, a.perDay * 1.1), from: 2, to: 10, at: a.perDay },
    },
    {
      label: "Volume por ida",
      value: a.avgMl !== null ? nf(a.avgMl) : "–",
      unit: "ml",
      tone: "info",
      badge: `${a.withMl} de ${a.n} com ml`,
      text: a.mlRange
        ? `De ${nf(a.mlRange[0])} a ${nf(a.mlRange[1])} ml. Depende de quanto você bebeu; informe os ml em todas as idas para uma média mais fiel.`
        : "Nenhuma ida com volume informado. Informe os ml ao registrar para ver esta média.",
      meter: a.mlRange && {
        max: Math.max(600, a.mlRange[1] * 1.1),
        from: a.mlRange[0],
        to: a.mlRange[1],
        at: a.avgMl!,
      },
    },
    {
      label: "Intervalo entre idas",
      value: a.gap !== null ? nf(a.gap, 1) : "–",
      unit: "h",
      tone: "info",
      badge: "Sem contar o sono",
      text: a.gapRange
        ? `De ${nf(a.gapRange[0], 1)} a ${nf(a.gapRange[1], 1)} h. Intervalos acima de 8 h ficam de fora.`
        : "São necessárias duas idas no mesmo dia para calcular o intervalo.",
      meter: a.gapRange && { max: 8, from: a.gapRange[0], to: a.gapRange[1], at: a.gap! },
    },
    {
      label: "Idas por noite",
      value: nf(a.nightPerDay, 1),
      tone: nightTone.tone,
      badge: nightTone.tone === "warn" ? "Atenção" : "Na faixa",
      text: `${nightTone.text} Conta das 22h às 6h.`,
      meter: { max: Math.max(4, a.nightPerDay * 1.1), from: 0, to: 1, at: a.nightPerDay },
    },
  ];
  const total = a.dist.reduce((x, y) => x + y, 0) || 1;
  const top = a.dist.indexOf(Math.max(...a.dist));
  return (
    <section aria-label="Análise da micção" className="nv-analysis">
      <header>
        <h3>Análise do período</h3>
        <span>
          {a.n} {a.n === 1 ? "ida" : "idas"} em {a.days} {a.days === 1 ? "dia" : "dias"}
        </span>
      </header>
      <div className="nv-analysis-rows">
        {rows.map((r, i) => (
          <button
            key={r.label}
            type="button"
            aria-pressed={open === i}
            data-tone={r.tone}
            onClick={() => setOpen(i)}
          >
            <span>{r.label}</span>
            <b>
              {r.value}
              {r.unit && r.value !== "–" && <small> {r.unit}</small>}
            </b>
            <Meter {...r.meter} />
          </button>
        ))}
      </div>
      <p className="nv-analysis-text" data-tone={rows[open].tone} aria-live="polite">
        <b>{rows[open].badge}.</b> {rows[open].text}
      </p>
      <div className="nv-analysis-dist" aria-label="Quando você mais vai ao banheiro">
        {PERIODS.map((p, i) => (
          <div
            key={p.key}
            data-top={i === top}
            title={`${p.label}, ${p.span}: ${a.dist[i]} ${a.dist[i] === 1 ? "ida" : "idas"}`}
          >
            <b>{Math.round((a.dist[i] / total) * 100)}%</b>
            <i>
              <u
                style={{
                  height: `${(a.dist[i] / Math.max(1, ...a.dist)) * 100}%`,
                  background: p.color,
                }}
              />
            </i>
            <span>{p.label}</span>
            <small>{p.span}</small>
          </div>
        ))}
      </div>
      <p className="nv-analysis-note">
        {a.days < 3
          ? "Poucos dias com registro: as médias ficam mais confiáveis com 3 dias ou mais. "
          : a.busiest
            ? `Dia com mais idas: ${longDay(a.busiest[0])} (${a.busiest[1]}). `
            : ""}
        {climate}
        Referências amplas para adultos saudáveis (Cleveland Clinic). Não é um diagnóstico.
      </p>
    </section>
  );
}

type MeterProps = { max: number; from: number; to: number; at: number };
/** Régua: a faixa de referência (ou do menor ao maior registro) e onde está a sua média. */
function Meter({ max, from, to, at }: Partial<MeterProps>) {
  const pct = (v = 0) => `${Math.min(100, (v / (max || 1)) * 100)}%`;
  return (
    <i className="nv-analysis-meter" aria-hidden="true">
      {max !== undefined && (
        <>
          <u style={{ left: pct(from), right: `calc(100% - ${pct(to)})` }} />
          <em style={{ left: pct(at) }} />
        </>
      )}
    </i>
  );
}
