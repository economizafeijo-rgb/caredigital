import { ink } from "@/lib/ink";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ArrowDownRight, ArrowUpRight, Minus, X, type LucideIcon } from "lucide-react";
import { analyzeSeries } from "@/lib/metric-insights";

type Row = Record<string, number | string | undefined>;
type Series = { key: string; name: string; color: string };

const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });

/**
 * Painel compacto de uma área do histórico: o que aconteceu no período (leitura automática),
 * o que o indicador significa e a lista dos registros dia a dia.
 */
export function MetricDetail({
  title,
  eyebrow,
  icon: Icon,
  color,
  data,
  series,
  unit,
  decimals = 0,
  goal,
  goalLabel,
  about,
  onClose,
}: {
  title: string;
  eyebrow: string;
  icon: LucideIcon;
  color: string;
  data: Row[];
  series: Series[];
  unit: string;
  decimals?: number;
  goal?: number;
  goalLabel?: string;
  about?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const main = series[0];
  const labels = data.map((d) => String(d.day));
  const values = data.map((d) => Number(d[main.key] ?? 0));
  const stack = series.length > 1;
  // Em colunas empilhadas, a análise usa o total do dia.
  const totals = stack
    ? data.map((d) => series.reduce((s, x) => s + Number(d[x.key] ?? 0), 0))
    : values;
  const a = analyzeSeries(labels, totals, goal);
  const fmt = (v: number) => `${nf(v, decimals)} ${unit}`;

  const lines: string[] = [];
  if (a) {
    lines.push(
      `${a.n} ${a.n === 1 ? "dia com registro" : "dias com registro"}, de ${labels[0]} a ${labels[labels.length - 1]}. Média de ${fmt(a.avg)} por dia.`,
    );
    if (a.n > 1) {
      lines.push(
        `Maior valor: ${fmt(a.max.value)} em ${a.max.label}. Menor: ${fmt(a.min.value)} em ${a.min.label}.`,
      );
      lines.push(
        a.trend === "estável"
          ? `Sem mudança clara: do começo ao fim a diferença foi de ${a.delta > 0 ? "+" : ""}${fmt(a.delta)}.`
          : `Tendência ${a.trend}: de ${fmt(a.first)} para ${fmt(a.last)} (${a.delta > 0 ? "+" : ""}${fmt(a.delta)}).`,
      );
      if (a.jump && Math.abs(a.jump.diff) > 0)
        lines.push(
          `Maior salto de um dia para o outro: ${a.jump.diff > 0 ? "+" : ""}${fmt(a.jump.diff)} entre ${a.jump.from} e ${a.jump.to}.`,
        );
      lines.push(
        a.irregularity > 40
          ? "Os dias foram bem diferentes entre si: uma rotina mais regular deixa a leitura mais confiável."
          : a.irregularity < 12
            ? "Os dias foram parecidos entre si: rotina estável."
            : "Houve oscilação moderada entre os dias.",
      );
    }
    if (goal && a.atGoal !== null)
      lines.push(`${goalLabel ?? "Meta"} de ${fmt(goal)} atingida em ${a.atGoal} de ${a.n} dias.`);
    if (stack) {
      const sums = series.map((s) => data.reduce((t, d) => t + Number(d[s.key] ?? 0), 0));
      const all = sums.reduce((x, y) => x + y, 0) || 1;
      lines.push(
        `Divisão do que foi registrado: ${series.map((s, i) => `${s.name.toLowerCase()} ${nf((sums[i] / all) * 100)}%`).join(", ")}.`,
      );
    }
  }

  const rows = [...data].reverse();
  const deltaOf = (i: number) => {
    const next = rows[i + 1];
    if (!next) return null;
    return totals[data.length - 1 - i] - totals[data.length - 2 - i];
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${title}: registros e análise`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="nv-flip flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden border border-white/10 bg-[#10131a] text-white shadow-2xl sm:max-h-[84dvh]">
        <header className="flex items-start gap-3 border-b border-white/10 p-3.5">
          <span
            className="grid size-9 shrink-0 place-items-center"
            style={{ background: `${color}2e`, color }}
          >
            <Icon size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold text-white/55">{eyebrow}</p>
            <h3 className="text-sm font-bold leading-tight">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="grid size-9 shrink-0 place-items-center text-white/70 hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {a ? (
            <>
              <dl className="grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    ["Média", fmt(a.avg)],
                    ["Maior", fmt(a.max.value)],
                    ["Menor", fmt(a.min.value)],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="bg-white/[.05] px-2 py-2">
                    <dt className="text-[10px] text-white/55">{k}</dt>
                    <dd
                      className="text-sm font-extrabold tabular-nums"
                      style={{ color: ink(color) }}
                    >
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <h4 className="mt-3 text-xs font-bold text-white/80">O que aconteceu</h4>
              <ul className="mt-1.5 grid gap-1.5 text-[13px] leading-snug text-white/80">
                {lines.map((l) => (
                  <li key={l} className="flex gap-2">
                    <i
                      className="mt-[7px] size-1.5 shrink-0 rounded-full"
                      style={{ background: color }}
                    />
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
              {about && (
                <>
                  <h4 className="mt-3 text-xs font-bold text-white/80">Como ler</h4>
                  <p className="mt-1 text-[12.5px] leading-snug text-white/65">{about}</p>
                </>
              )}
              <h4 className="mt-3 text-xs font-bold text-white/80">Registros</h4>
              <table className="mt-1.5 w-full text-left text-[12.5px] tabular-nums">
                <thead className="text-[10px] text-white/50">
                  <tr>
                    <th className="py-1 font-semibold">Dia</th>
                    {series.map((s) => (
                      <th key={s.key} className="py-1 text-right font-semibold">
                        {s.name}
                      </th>
                    ))}
                    <th className="py-1 text-right font-semibold">Vs. dia anterior</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const d = deltaOf(i);
                    const Dl =
                      d === null || Math.abs(d) < 0.05
                        ? Minus
                        : d > 0
                          ? ArrowUpRight
                          : ArrowDownRight;
                    return (
                      <tr key={String(r.day) + i} className="border-t border-white/[.07]">
                        <td className="py-1.5 text-white/70">{String(r.day)}</td>
                        {series.map((s) => (
                          <td key={s.key} className="py-1.5 text-right font-semibold">
                            {nf(Number(r[s.key] ?? 0), decimals)}
                          </td>
                        ))}
                        <td className="py-1.5 text-right text-white/60">
                          {d === null ? (
                            "–"
                          ) : (
                            <span className="inline-flex items-center gap-0.5">
                              <Dl size={12} />
                              {d > 0 ? "+" : ""}
                              {nf(d, decimals)}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-[11px] leading-snug text-white/45">
                Leitura automática dos seus registros, sem valor de diagnóstico. Dias sem registro
                não aparecem.
              </p>
            </>
          ) : (
            <p className="text-sm text-white/65">Ainda não há registros neste período.</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
