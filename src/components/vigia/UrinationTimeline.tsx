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
  // Um dia: faixa alta, com espaço para afastar idas próximas umas das outras.
  const laneH = days === 1 ? 118 : 44;
  const axisH = 20;
  const H = dayStarts.length * laneH + axisH;
  const iw = Math.max(120, w - labelW - totalW - 10);
  // Um dia só: o eixo "aproxima" das horas com idas (1 h de folga), para separar idas próximas.
  const H1 = 3_600_000;
  const zoom = (() => {
    if (days !== 1 || !trips.length) return { a: 0, b: 24 };
    const d0 = dayStarts[0];
    const hs = trips.map((t) => (t.t - d0) / H1);
    let a = Math.max(0, Math.floor(Math.min(...hs)) - 1);
    let b = Math.min(24, Math.ceil(Math.max(...hs, (Date.now() - d0) / H1)) + 1);
    if (b - a < 6) {
      const mid = (a + b) / 2;
      a = Math.max(0, Math.floor(mid - 3));
      b = Math.min(24, a + 6);
    }
    return { a, b };
  })();
  const span = zoom.b - zoom.a;
  const xh = (t: number, d0: number) => labelW + (((t - d0) / H1 - zoom.a) / span) * iw;
  const xHour = (h: number) => labelW + ((h - zoom.a) / span) * iw;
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
            // Afasta as bolhas que se encostariam: sobe/desce até não sobrepor (sem esconder nenhuma ida).
            const placed: { i: number; x: number; y: number; r: number }[] = [];
            const room = laneH / 2 - 4;
            for (const tp of lane) {
              const r = radius(tp.ml);
              const x = Math.min(labelW + iw - r - 2, Math.max(labelW + r + 2, xh(tp.t, d0)));
              const step = r * 1.15;
              let y = 0;
              for (const k of [0, -1, 1, -2, 2, -3, 3]) {
                const cand = Math.max(-(room - r), Math.min(room - r, k * step));
                if (placed.every((p) => Math.hypot(p.x - x, p.y - cand) >= p.r + r + 2)) {
                  y = cand;
                  break;
                }
                y = cand;
              }
              placed.push({ i: tp.i, x, y, r });
            }
            const posOf = (i: number) => placed.find((p) => p.i === i)!;
            return (
              <g key={d0}>
                <rect
                  x={labelW}
                  y={y0 + 3}
                  width={iw}
                  height={laneH - 6}
                  rx={8}
                  fill="currentColor"
                  className="text-muted-foreground"
                  opacity={0.08}
                />
                {Array.from({ length: 25 }, (_, h) => h)
                  .filter(
                    (h) =>
                      h > zoom.a &&
                      h < zoom.b &&
                      (span <= 8 ? true : span <= 14 ? h % 2 === 0 : h % 3 === 0),
                  )
                  .map((h) => (
                    <line
                      key={h}
                      x1={xHour(h)}
                      x2={xHour(h)}
                      y1={y0 + 6}
                      y2={y0 + laneH - 6}
                      stroke="currentColor"
                      className="text-border"
                      strokeDasharray="2 5"
                      opacity={0.45}
                    />
                  ))}
                {/* noite: 0h-6h e 22h-24h */}
                <rect
                  x={xHour(Math.max(0, zoom.a))}
                  y={y0 + 3}
                  width={Math.max(0, xHour(Math.min(6, zoom.b)) - xHour(Math.max(0, zoom.a)))}
                  height={laneH - 6}
                  fill={NIGHT}
                />
                <rect
                  x={xHour(Math.max(22, zoom.a))}
                  y={y0 + 3}
                  width={Math.max(0, xHour(Math.min(24, zoom.b)) - xHour(Math.max(22, zoom.a)))}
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
                  const pos = posOf(tp.i);
                  const r = pos.r;
                  const cx = pos.x;
                  const by = cy + pos.y;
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
                      {/* haste até o horário exato no eixo do dia */}
                      {pos.y !== 0 && (
                        <line
                          x1={xh(tp.t, d0)}
                          x2={cx}
                          y1={cy}
                          y2={by}
                          stroke={fill}
                          strokeWidth="1.5"
                          opacity=".6"
                        />
                      )}
                      <circle cx={xh(tp.t, d0)} cy={cy} r="2" fill={fill} />
                      <circle
                        cx={cx}
                        cy={by}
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
                          y={by + 3.5}
                          textAnchor="middle"
                          fontSize={r >= 15 ? 11 : 9.5}
                          fontWeight="800"
                          fill="#0b1230"
                          pointerEvents="none"
                        >
                          {tp.ml}
                        </text>
                      )}
                      {days === 1 && on && (
                        <text
                          x={cx}
                          y={pos.y > 0 ? by - r - 4 : by + r + 11}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={on ? 800 : 600}
                          className={on ? "fill-foreground" : "fill-muted-foreground"}
                          pointerEvents="none"
                        >
                          {hhmm(tp.t)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {Array.from({ length: 25 }, (_, h) => h)
            .filter(
              (h) =>
                h >= zoom.a &&
                h <= zoom.b &&
                (span <= 8 ? true : span <= 14 ? h % 2 === 0 : h % 3 === 0),
            )
            .map((h) => (
              <g key={h}>
                {(days === 1 || h % 6 === 0) && (
                  <text
                    x={xHour(h)}
                    y={H - 6}
                    textAnchor={h === zoom.a ? "start" : h === zoom.b ? "end" : "middle"}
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
        <details open={days === 1} className="border-t border-border pt-2">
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
