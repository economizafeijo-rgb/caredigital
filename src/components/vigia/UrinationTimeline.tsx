import { useEffect, useMemo, useRef, useState } from "react";
import { acreDateKey } from "@/lib/acre-time";
import { rangeDays, type RangeId } from "@/lib/health-ranges";
import type { UrineRow } from "./useHealthSeries";

const tz = "America/Rio_Branco";
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
const dayLabel = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  })
    .format(new Date(ms))
    .replace(".", "");
const VOLUME_LABEL: Record<string, string> = {
  pouco: "pouco",
  moderado: "moderado",
  muito: "muito",
};
const COLOR = "#38bdf8";
const NIGHT = "rgba(129,140,248,.10)";

type Trip = { t: number; ml: number | null; volume: string; i: number };

/**
 * Cada ida ao banheiro no seu horário exato: a altura da haste é o volume informado.
 * Faixas escuras marcam a noite (22h às 6h). Toque numa ida para ver hora e quantidade.
 */
export function UrinationTimeline({ urine, range }: { urine: UrineRow[]; range: RangeId }) {
  const days = rangeDays(range);
  const tooLong = days > 31;
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Janela do período: do começo do primeiro dia até o fim de hoje, no horário do Acre.
  const { start, end } = useMemo(() => {
    const today = acreDateKey();
    const endMs = Date.parse(`${today}T23:59:59-05:00`);
    const startMs = Date.parse(`${today}T00:00:00-05:00`) - (days - 1) * 86_400_000;
    return { start: startMs, end: endMs };
  }, [days]);

  const trips = useMemo<Trip[]>(
    () =>
      urine
        .map((u) => ({
          t: Date.parse(u.at),
          ml: u.ml && Number(u.ml) > 0 ? Number(u.ml) : null,
          volume: String(u.volume ?? ""),
        }))
        .filter((u) => Number.isFinite(u.t) && u.t >= start && u.t <= end)
        .sort((a, b) => a.t - b.t)
        .map((u, i) => ({ ...u, i })),
    [urine, start, end],
  );

  if (tooLong)
    return (
      <p className="border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
        Para ver cada ida ao banheiro com hora e volume, escolha um período de até 30 dias.
      </p>
    );

  const H = 190;
  const pad = { l: 40, r: 12, t: 18, b: 26 };
  const iw = w - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxMl = Math.max(400, ...trips.map((t) => t.ml ?? 0));
  const top = Math.ceil(maxMl / 100) * 100;
  const x = (t: number) => pad.l + ((t - start) / (end - start)) * iw;
  const y = (ml: number) => pad.t + ih - (ml / top) * ih;
  const ticksY = [0, top / 2, top];

  // Rótulos do eixo X: horas (um dia) ou dias (vários dias).
  const xTicks: { t: number; label: string }[] =
    days === 1
      ? [0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => ({
          t: start + h * 3_600_000,
          label: `${String(h % 24).padStart(2, "0")}h`,
        }))
      : Array.from({ length: days }, (_, i) => start + i * 86_400_000)
          .filter((_, i, all) => all.length <= 8 || i % Math.ceil(all.length / 8) === 0)
          .map((t) => ({ t: t + 12 * 3_600_000, label: dayLabel(t).replace(/^\w+, /, "") }));

  // Faixas da noite (22h às 6h) para enxergar idas noturnas.
  const nights = Array.from({ length: days + 1 }, (_, i) => {
    const d0 = start + (i - 1) * 86_400_000;
    return { a: Math.max(start, d0 + 22 * 3_600_000), b: Math.min(end, d0 + 30 * 3_600_000) };
  }).filter((n) => n.b > n.a);

  const focus = sel !== null ? trips[sel] : (trips[trips.length - 1] ?? null);
  const withMl = trips.filter((t) => t.ml !== null);
  const gaps = trips.slice(1).map((t, i) => t.t - trips[i].t);
  const gapOf = (i: number) => (i > 0 ? trips[i].t - trips[i - 1].t : null);
  const fmtGap = (ms: number) => {
    const m = Math.round(ms / 60_000);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-l-2 border-sky-400 pl-3">
        <div>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {focus
              ? `${dayLabel(focus.t)} · ${hhmm(focus.t)}${sel === null ? " · última ida" : ""}`
              : "Nenhuma ida registrada no período"}
          </p>
          {focus && (
            <p className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-extrabold tabular-nums text-sky-500">
                {focus.ml !== null ? `${focus.ml} ml` : VOLUME_LABEL[focus.volume] || "sem volume"}
              </span>
              {gapOf(focus.i) !== null && (
                <span className="text-xs text-muted-foreground">
                  {fmtGap(gapOf(focus.i)!)} depois da ida anterior
                </span>
              )}
            </p>
          )}
        </div>
        <dl className="flex flex-wrap gap-1.5 text-[11px]">
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Idas</dt>
            <dd className="font-bold tabular-nums">{trips.length}</dd>
          </div>
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Volume médio</dt>
            <dd className="font-bold tabular-nums">
              {withMl.length
                ? `${Math.round(withMl.reduce((a, t) => a + (t.ml ?? 0), 0) / withMl.length)} ml`
                : "—"}
            </dd>
          </div>
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Intervalo médio</dt>
            <dd className="font-bold tabular-nums">
              {gaps.length ? fmtGap(gaps.reduce((a, b) => a + b, 0) / gaps.length) : "—"}
            </dd>
          </div>
        </dl>
      </div>

      <div ref={box} className="w-full">
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`${trips.length} idas ao banheiro no período, cada uma no seu horário`}
          onMouseLeave={() => setSel(null)}
        >
          {nights.map((n, i) => (
            <rect key={i} x={x(n.a)} y={pad.t} width={x(n.b) - x(n.a)} height={ih} fill={NIGHT} />
          ))}
          {ticksY.map((v) => (
            <g key={v}>
              <line
                x1={pad.l}
                x2={w - pad.r}
                y1={y(v)}
                y2={y(v)}
                stroke="currentColor"
                className="text-border"
                strokeDasharray={v === 0 ? undefined : "2 6"}
              />
              <text
                x={pad.l - 6}
                y={y(v) + 3}
                textAnchor="end"
                fontSize="10"
                className="fill-muted-foreground"
              >
                {v}
              </text>
            </g>
          ))}
          <text x={pad.l - 6} y={pad.t - 6} textAnchor="end" fontSize="10" fill={COLOR}>
            ml
          </text>
          {xTicks.map((tk) => (
            <text
              key={tk.t}
              x={x(tk.t)}
              y={H - 8}
              textAnchor="middle"
              fontSize="10"
              className="fill-muted-foreground"
            >
              {tk.label}
            </text>
          ))}
          {trips.map((tp) => {
            const cx = x(tp.t);
            const on = focus?.i === tp.i;
            const dim = sel !== null && !on;
            const cy = tp.ml !== null ? y(tp.ml) : y(0) - 6;
            return (
              <g
                key={tp.i}
                onMouseEnter={() => setSel(tp.i)}
                onClick={() => setSel(tp.i)}
                style={{ cursor: "pointer", opacity: dim ? 0.35 : 1 }}
              >
                <rect x={cx - 9} y={pad.t} width={18} height={ih} fill="transparent" />
                {tp.ml !== null && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={y(0)}
                    y2={cy}
                    stroke={COLOR}
                    strokeWidth={on ? 3 : 2}
                    strokeLinecap="round"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={on ? 6 : 4.5}
                  fill={tp.ml !== null ? COLOR : "transparent"}
                  stroke={COLOR}
                  strokeWidth={2}
                />
                {on && tp.ml !== null && (
                  <text
                    x={cx}
                    y={cy - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    className="fill-foreground"
                  >
                    {tp.ml}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: COLOR }} /> ida com volume (ml)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full border-2" style={{ borderColor: COLOR }} /> ida sem
          volume informado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-4" style={{ background: "rgba(129,140,248,.35)" }} /> noite (22h às
          6h)
        </span>
      </p>

      {trips.length > 0 && (
        <details className="border-t border-border pt-2">
          <summary className="cursor-pointer text-xs font-semibold">
            Ver cada ida ({trips.length})
          </summary>
          <ul className="mt-2 grid max-h-56 gap-px overflow-y-auto bg-border text-xs">
            {[...trips].reverse().map((tp) => (
              <li key={tp.i}>
                <button
                  type="button"
                  onClick={() => setSel(tp.i)}
                  className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 bg-card px-3 py-1.5 text-left hover:bg-muted ${focus?.i === tp.i ? "bg-muted" : ""}`}
                >
                  <span>
                    {dayLabel(tp.t)} · <b className="tabular-nums">{hhmm(tp.t)}</b>
                  </span>
                  <span className="font-bold tabular-nums text-sky-500">
                    {tp.ml !== null ? `${tp.ml} ml` : VOLUME_LABEL[tp.volume] || "—"}
                  </span>
                  <span className="w-20 text-right text-muted-foreground tabular-nums">
                    {gapOf(tp.i) !== null ? `+${fmtGap(gapOf(tp.i)!)}` : "primeira"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
