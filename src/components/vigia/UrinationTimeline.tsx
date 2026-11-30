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

  // Uma faixa por dia (mais recente em cima); cada ida é uma bolha no horário exato,
  // do tamanho do volume, com os ml escritos dentro.
  const dayStarts = Array.from({ length: days }, (_, i) => start + (days - 1 - i) * 86_400_000);
  const labelW = days === 1 ? 0 : w < 420 ? 62 : 74;
  // Coluna da direita: total do dia (ml e número de idas).
  const totalW = w < 420 ? 52 : 64;
  const laneH = days === 1 ? 64 : 40;
  const axisH = 20;
  const H = dayStarts.length * laneH + axisH;
  const iw = Math.max(120, w - labelW - totalW - 10);
  const xh = (t: number, d0: number) => labelW + ((t - d0) / 86_400_000) * iw;
  const totalX = labelW + iw + 10;
  const maxMl = Math.max(300, ...trips.map((t) => t.ml ?? 0));
  const radius = (ml: number | null) =>
    ml === null ? 6 : Math.round(7 + Math.sqrt(ml / maxMl) * (days === 1 ? 14 : w < 420 ? 6 : 9));
  const night = (t: number) => {
    const h = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(
        new Date(t),
      ),
    );
    return h >= 22 || h < 6;
  };
  const focus = sel !== null ? trips[sel] : (trips[trips.length - 1] ?? null);
  const withMl = trips.filter((t) => t.ml !== null);
  const totalMl = withMl.reduce((a, t) => a + (t.ml ?? 0), 0);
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
          <div className="border border-sky-500/40 bg-sky-500/10 px-2 py-1">
            <dt className="text-muted-foreground">Total do período</dt>
            <dd className="font-bold tabular-nums">
              {totalMl ? `${totalMl.toLocaleString("pt-BR")} ml` : "—"} · {trips.length} idas
            </dd>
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
          {dayStarts.map((d0, row) => {
            const y0 = row * laneH;
            const cy = y0 + laneH / 2;
            const lane = trips.filter((tp) => tp.t >= d0 && tp.t < d0 + 86_400_000);
            return (
              <g key={d0}>
                <rect
                  x={labelW}
                  y={y0 + 3}
                  width={iw}
                  height={laneH - 6}
                  rx={laneH / 2 - 3}
                  fill="currentColor"
                  className="text-muted-foreground"
                  opacity={0.08}
                />
                {/* noite: 0h-6h e 22h-24h */}
                <rect
                  x={xh(d0, d0)}
                  y={y0 + 3}
                  width={(6 / 24) * iw}
                  height={laneH - 6}
                  fill={NIGHT}
                />
                <rect
                  x={xh(d0 + 22 * 3_600_000, d0)}
                  y={y0 + 3}
                  width={(2 / 24) * iw}
                  height={laneH - 6}
                  fill={NIGHT}
                />
                {labelW > 0 && (
                  <text
                    x={0}
                    y={cy + 4}
                    fontSize="11"
                    fontWeight="600"
                    className="fill-muted-foreground"
                  >
                    {dayLabel(d0 + 12 * 3_600_000)}
                  </text>
                )}
                {lane.length > 0 && (
                  <g>
                    <text
                      x={totalX + totalW}
                      y={cy + (days === 1 ? -2 : 0)}
                      textAnchor="end"
                      fontSize={w < 420 ? 11 : 12}
                      fontWeight="800"
                      className="fill-foreground tabular-nums"
                    >
                      {(() => {
                        const ml = lane.reduce((a, t) => a + (t.ml ?? 0), 0);
                        return ml ? `${ml.toLocaleString("pt-BR")} ml` : "—";
                      })()}
                    </text>
                    <text
                      x={totalX + totalW}
                      y={cy + 11}
                      textAnchor="end"
                      fontSize="9.5"
                      className="fill-muted-foreground"
                    >
                      {lane.length} {lane.length === 1 ? "ida" : "idas"}
                    </text>
                  </g>
                )}
                {lane.length === 0 && (
                  <text
                    x={labelW + iw / 2}
                    y={cy + 4}
                    textAnchor="middle"
                    fontSize="10"
                    className="fill-muted-foreground"
                    opacity={0.6}
                  >
                    sem registro
                  </text>
                )}
                {lane.map((tp) => {
                  const r = radius(tp.ml);
                  const cx = Math.min(labelW + iw - r - 2, Math.max(labelW + r + 2, xh(tp.t, d0)));
                  const on = focus?.i === tp.i;
                  const dim = sel !== null && !on;
                  const fill = night(tp.t) ? "#818cf8" : COLOR;
                  return (
                    <g
                      key={tp.i}
                      onMouseEnter={() => setSel(tp.i)}
                      onClick={() => setSel(tp.i)}
                      style={{
                        cursor: "pointer",
                        opacity: dim ? 0.4 : 1,
                        transition: "opacity 150ms",
                      }}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r + (on ? 3 : 0)}
                        fill={tp.ml !== null ? fill : "transparent"}
                        fillOpacity={tp.ml !== null ? 0.9 : 1}
                        stroke={on ? "#fff" : fill}
                        strokeWidth={on ? 2.5 : 2}
                        strokeDasharray={tp.ml === null ? "3 2" : undefined}
                      />
                      {tp.ml !== null && r >= 11 && (
                        <text
                          x={cx}
                          y={cy + 3.5}
                          textAnchor="middle"
                          fontSize={r >= 15 ? 11 : 9.5}
                          fontWeight="800"
                          fill="#0b1230"
                          pointerEvents="none"
                        >
                          {tp.ml}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
            <g key={h}>
              <line
                x1={labelW + (h / 24) * iw}
                x2={labelW + (h / 24) * iw}
                y1={0}
                y2={dayStarts.length * laneH}
                stroke="currentColor"
                className="text-border"
                strokeDasharray="2 5"
                opacity={h % 6 === 0 ? 0.9 : 0.4}
              />
              {(days === 1 || h % 6 === 0) && (
                <text
                  x={labelW + (h / 24) * iw}
                  y={H - 6}
                  textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}
                  fontSize="10"
                  className="fill-muted-foreground"
                >
                  {String(h).padStart(2, "0")}h
                </text>
              )}
            </g>
          ))}
          <text
            x={totalX + totalW}
            y={H - 6}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            className="fill-muted-foreground"
          >
            total do dia
          </text>
        </svg>
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: COLOR }} /> ida de dia (ml
          dentro da bolha; maior = mais volume)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: "#818cf8" }} /> ida à noite (22h
          às 6h)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i
            className="size-2.5 rounded-full border-2 border-dashed"
            style={{ borderColor: COLOR }}
          />{" "}
          sem volume informado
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
