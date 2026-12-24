import { ink } from "@/lib/ink";
import { useChartHeight } from "@/hooks/use-chart-height";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Bucket } from "@/lib/health-ranges";

export type ChartSeries = {
  id: string;
  label: string;
  color: string;
  unit: string;
  values: number[];
  type: "bar" | "line";
  /** Eixo esquerdo (a) ou direito (b), para unidades diferentes no mesmo gráfico. */
  axis?: "a" | "b";
  /** Como resumir o período: soma, média dos intervalos com dado ou último valor. */
  agg?: "sum" | "avg";
  /** Linha de limite no mesmo eixo. */
  limit?: { value: number; label: string };
  digits?: number;
  /** Rótulo curto da faixa (até ~6 letras). */
  short?: string;
  /** Partes empilhadas da barra (ex.: tipos de líquido). A soma deve bater com `values`. */
  parts?: { key: string; label: string; color: string; values: number[] }[];
};

export type DetailRow = { at: number; label: string; value: string; note?: string };
export type BucketDetail = { rows: DetailRow[]; summary?: string };

const PAD = { l: 44, r: 12, t: 18, b: 24 };
const LANE = 24;
const TEMP_LANE = 36;
const isTemp = (s: { unit: string }) => s.unit === "°C";
const laneH = (s: { unit: string }) => (isTemp(s) ? TEMP_LANE : LANE);
/** Cor pela sensação de calor: frio azul, ameno verde, quente amarelo/laranja, muito quente vermelho. */
export const heatColor = (t: number) =>
  t < 22 ? "#38bdf8" : t < 26 ? "#34d399" : t < 29 ? "#facc15" : t < 32 ? "#fb923c" : "#f87171";
const heatLabel = (t: number) =>
  t < 22
    ? "fresco"
    : t < 26
      ? "ameno"
      : t < 29
        ? "quente"
        : t < 32
          ? "muito quente"
          : "calor forte";

/** Teto "redondo" e justo: 480 vira 600 (não 1.000), para as barras ocuparem o gráfico. */
const nice = (max: number) => {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / p;
  const steps = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10];
  return (steps.find((x) => f <= x) ?? 10) * p;
};
const fmt = (v: number, d = 0) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** Degraus: o acumulado só sobe quando há registro, sem curvas que inventam valores. */
function steps(pts: [number, number][], slot: number) {
  if (!pts.length) return "";
  let d = `M${pts[0][0] - slot / 2},${pts[0][1]}`;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    d += ` L${x - slot / 2},${y} L${x + slot / 2},${y}`;
  }
  return d;
}

/** Gráfico interativo: um eixo só (a série principal); séries de outra unidade viram faixas abaixo, com o valor de cada intervalo. */
export function HealthChart({
  buckets,
  series,
  title,
  hint,
  details,
  onDrill,
}: {
  buckets: Bucket[];
  series: ChartSeries[];
  title?: string;
  hint?: string;
  /** Registros de um intervalo (hora exata, item, quantidade): aparecem ao clicar na barra. */
  details?: (i: number) => BucketDetail;
  /** Abre o gráfico hora a hora do dia clicado. */
  onDrill?: (i: number) => void;
}) {
  const [off, setOff] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState<number | null>(null);
  const [pin, setPin] = useState<number | null>(null);
  const n = buckets.length;
  const cur = pick ?? pin;
  const [cum, setCum] = useState(false);
  const cumOf = (s: ChartSeries) => {
    let t = 0;
    return s.values.map((v) => (t += v));
  };
  const canCum = (s: ChartSeries) => s.type === "bar" && s.agg === "sum";
  const vis = series.filter((s) => !off.has(s.id));
  // A largura do desenho acompanha a do cartão: o gráfico mantém texto e altura compactos em qualquer tela.
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  const lanes = vis.filter(
    (s) => (s.axis ?? "a") === "b" && series.some((x) => (x.axis ?? "a") === "a" && !off.has(x.id)),
  );
  const main = vis.filter((s) => !lanes.includes(s));
  const plotH = useChartHeight(W > 560 ? 168 : 190);
  const lanesH = lanes.reduce((t, s) => t + laneH(s), 0);
  const H = PAD.t + plotH + lanesH + PAD.b;
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setW(Math.round(Math.min(900, Math.max(280, el.clientWidth))));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const iw = W - PAD.l - PAD.r;
  const ih = plotH;
  const slot = iw / Math.max(1, n);
  const cx = (i: number) => PAD.l + (i + 0.5) * slot;

  // Limite diário não cabe num gráfico hora a hora (achata as barras); vale no acumulado e por dia.
  const limitOf = (s: ChartSeries) =>
    s.limit && !(n === 24 && !cum && /\/dia/.test(s.limit.label)) ? s.limit : undefined;
  const mainMax = useMemo(() => {
    const top = Math.max(
      0,
      ...main.flatMap((s) => [...(cum && canCum(s) ? cumOf(s) : s.values), limitOf(s)?.value ?? 0]),
    );
    return nice(top * 1.1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [main, cum, n]);
  const y = (v: number) => PAD.t + ih - (v / mainMax) * ih;
  const step = Math.ceil(n / 8);
  const mainUnit = main[0]?.unit ?? "";
  // Até onde o acumulado vai: o intervalo atual (não desenha o futuro).
  const nowIdx = (() => {
    const t = Date.now();
    let k = n - 1;
    while (k > 0 && buckets[k].startMs > t) k--;
    return k;
  })();

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setPick(Math.min(n - 1, Math.max(0, Math.floor((x - PAD.l) / slot))));
  }
  function click(e: React.MouseEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.min(n - 1, Math.max(0, Math.floor((x - PAD.l) / slot)));
    setPin((p) => (p === i ? null : i));
  }
  function key(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setPin((p) => (p === cur ? null : cur));
      return;
    }
    if (e.key === "ArrowRight") setPick((p) => Math.min(n - 1, (p ?? -1) + 1));
    else if (e.key === "ArrowLeft") setPick((p) => Math.max(0, (p ?? n) - 1));
    else if (e.key === "Escape") setPick(null);
  }

  const summary = (s: ChartSeries) => {
    const filled = s.values.filter((v) => v > 0);
    const sum = s.values.reduce((a, b) => a + b, 0);
    return s.agg === "avg" ? (filled.length ? sum / filled.length : 0) : sum;
  };

  return (
    <div className="border border-border bg-card p-3">
      {(title || hint) && (
        <div className="mb-2">
          {title && <h3 className="text-sm font-bold">{title}</h3>}
          {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
        </div>
      )}
      <div className="mb-2 flex flex-wrap gap-1" role="group" aria-label="Séries do gráfico">
        {series.map((s) => {
          const on = !off.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              title={on ? "Toque para ocultar" : "Toque para mostrar"}
              onClick={() =>
                setOff((o) => {
                  const next = new Set(o);
                  if (next.has(s.id)) next.delete(s.id);
                  else next.add(s.id);
                  return next;
                })
              }
              className={`inline-flex h-7 items-center gap-1.5 border px-2 text-[11px] font-semibold transition-colors ${on ? "border-border bg-muted/50 text-foreground" : "border-dashed border-border text-muted-foreground line-through opacity-70"}`}
            >
              {s.type === "bar" ? (
                <i className="h-2.5 w-2 rounded-[1px]" style={{ background: s.color }} />
              ) : (
                <i className="relative h-0.5 w-3.5" style={{ background: s.color }}>
                  <b
                    className="absolute -top-[3px] left-1/2 size-2 -translate-x-1/2 rounded-full border-2 bg-card"
                    style={{ borderColor: s.color }}
                  />
                </i>
              )}
              {s.label}
              <span className="font-normal text-muted-foreground">({s.unit})</span>
            </button>
          );
        })}
      </div>

      {vis.some(canCum) && (
        <div className="relative mb-2 inline-flex border border-border text-[11px] font-semibold lg:-mt-10 lg:ml-auto lg:flex lg:w-fit">
          {[
            [false, n === 24 ? "Hora a hora" : "Por período"],
            [true, "Acumulado"],
          ].map(([v, l]) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={cum === v}
              onClick={() => setCum(v as boolean)}
              className={`h-7 px-3 transition-colors ${cum === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
            >
              {l as string}
            </button>
          ))}
        </div>
      )}

      {/* Leitura do ponto tocado, ou resumo do período */}
      <div
        className="mb-1 h-[2.9rem] overflow-hidden border-l-2 border-primary/60 bg-muted/30 px-2.5 py-1"
        aria-live="polite"
      >
        <p className="truncate text-[10.5px] font-semibold text-muted-foreground">
          {cur !== null ? buckets[cur].long : "Total do período · toque numa barra"}
        </p>
        <div className="mt-0.5 flex gap-x-4 overflow-hidden whitespace-nowrap">
          {vis.map((s) => {
            const v = cur !== null ? s.values[cur] : summary(s);
            const dg = s.digits ?? (s.unit === "g" ? 1 : 0);
            return (
              <span
                key={s.id}
                className="flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums"
              >
                <i className="size-2 self-center rounded-full" style={{ background: s.color }} />
                <b className="text-base font-extrabold leading-tight">{fmt(v, dg)}</b>
                <span className="text-[11px] text-muted-foreground">
                  {s.unit}
                  {cur === null && s.agg === "avg" ? " (média)" : ""}
                  {cur === null &&
                  s.type === "bar" &&
                  s.agg === "sum" &&
                  s.values.filter((x) => x > 0).length > 1
                    ? ` · média ${fmt(s.values.reduce((a, b) => a + b, 0) / s.values.filter((x) => x > 0).length, dg)}`
                    : ""}
                  {cur !== null && v === 0 ? " · sem registro" : ""}
                  {cum && cur !== null && canCum(s)
                    ? ` · acumulado ${fmt(cumOf(s)[cur], dg)} ${s.unit}`
                    : ""}
                </span>
              </span>
            );
          })}
          {!vis.length && (
            <span className="text-xs text-muted-foreground">Ligue uma série acima.</span>
          )}
        </div>
      </div>

      <div ref={boxRef} className="w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={`block w-full touch-pan-y select-none outline-none ${details ? "cursor-pointer" : ""}`}
          role="img"
          tabIndex={0}
          aria-label={`${title ?? "Gráfico"}. Use as setas para navegar pelos intervalos.`}
          onPointerMove={move}
          onPointerDown={move}
          onClick={click}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPick(null)}
          onKeyDown={key}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const yy = PAD.t + ih - f * ih;
            return (
              <g key={f}>
                <line
                  x1={PAD.l}
                  x2={W - PAD.r}
                  y1={yy}
                  y2={yy}
                  stroke="currentColor"
                  strokeOpacity={f === 0 ? 0.35 : 0.08}
                />
                <text
                  x={PAD.l - 6}
                  y={yy + 3.5}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="currentColor"
                  opacity=".6"
                >
                  {fmt(mainMax * f, mainMax < 10 ? 1 : 0)}
                </text>
              </g>
            );
          })}
          {main.length > 0 && (
            <text
              x={PAD.l - 6}
              y={PAD.t - 7}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill="currentColor"
              opacity=".7"
            >
              {mainUnit}
            </text>
          )}
          {lanes.map((s, li) => {
            const top = PAD.t + ih + 4 + lanes.slice(0, li).reduce((t, x) => t + laneH(x), 0);
            if (isTemp(s)) {
              // Faixa de temperatura: termômetro no rótulo, sol/lua por hora e cada valor na cor do calor.
              const hourly = n === 24;
              const hT = TEMP_LANE - 4;
              return (
                <g key={`lane-${s.id}`}>
                  <rect
                    x={PAD.l}
                    y={top}
                    width={iw}
                    height={hT}
                    rx={4}
                    fill="#f97316"
                    opacity=".06"
                  />
                  <g
                    transform={`translate(${PAD.l - 38},${top + hT / 2 - 7})`}
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="1.6"
                  >
                    <path d="M4 1.5a2 2 0 0 1 4 0v6.8a3.5 3.5 0 1 1-4 0z" />
                    <circle cx="6" cy="11" r="1.5" fill="#f97316" stroke="none" />
                    <path d="M6 4v6" strokeLinecap="round" />
                  </g>
                  <text
                    x={PAD.l - 6}
                    y={top + hT / 2 + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontWeight="800"
                    fill={ink("#f97316")}
                  >
                    °C
                  </text>
                  {s.values.map((v, i) => {
                    if (!(v > 0)) return null;
                    const on = cur === null || cur === i;
                    const c = heatColor(v);
                    const hour = new Date(buckets[i].startMs - 5 * 3_600_000).getUTCHours();
                    const day = hour >= 6 && hour < 18;
                    const cw = Math.max(4, slot - 3);
                    return (
                      <g key={i} opacity={on ? 1 : 0.45}>
                        <title>{`${buckets[i].long}: ${fmt(v, 1)}°C · ${heatLabel(v)}`}</title>
                        <rect
                          x={cx(i) - cw / 2}
                          y={top + 1}
                          width={cw}
                          height={hT - 2}
                          rx={3}
                          fill={c}
                          opacity={cur === i ? 0.35 : 0.16}
                        />
                        {slot >= 22 ? (
                          <>
                            {hourly &&
                              (day ? (
                                <g
                                  transform={`translate(${cx(i)},${top + 8})`}
                                  stroke="#facc15"
                                  strokeWidth="1.1"
                                  strokeLinecap="round"
                                >
                                  <circle r="2.4" fill="#facc15" stroke="none" />
                                  {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                                    <line
                                      key={a}
                                      x1="0"
                                      y1="-4"
                                      x2="0"
                                      y2="-5.4"
                                      transform={`rotate(${a})`}
                                    />
                                  ))}
                                </g>
                              ) : (
                                <path
                                  transform={`translate(${cx(i) - 3.5},${top + 3.5})`}
                                  d="M5 0a4.6 4.6 0 1 0 3.2 7.9A3.6 3.6 0 0 1 5 0z"
                                  fill="#c7d2fe"
                                />
                              ))}
                            <text
                              x={cx(i)}
                              y={top + (hourly ? hT - 5 : hT / 2 + 4)}
                              textAnchor="middle"
                              fontSize="10.5"
                              fontWeight="800"
                              fill={ink(c)}
                            >
                              {fmt(v, 0)}°
                            </text>
                          </>
                        ) : (
                          <circle
                            cx={cx(i)}
                            cy={top + hT / 2}
                            r={Math.min(4, slot / 2 - 1)}
                            fill={c}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            }
            const lmax = Math.max(0, ...s.values);
            const dg = s.digits ?? (s.unit === "h" ? 1 : 0);
            return (
              <g key={`lane-${s.id}`}>
                <rect
                  x={PAD.l}
                  y={top}
                  width={iw}
                  height={LANE - 4}
                  fill="currentColor"
                  opacity=".035"
                />
                <rect x={PAD.l - 40} y={top + LANE / 2 - 6} width="3" height="8" fill={s.color} />
                <text
                  x={PAD.l - 6}
                  y={top + LANE / 2 + 1.5}
                  textAnchor="end"
                  fontSize="10"
                  fontWeight="700"
                  fill="currentColor"
                  opacity=".75"
                >
                  {s.short ?? (s.unit || s.label.split(" ")[0].toLowerCase().slice(0, 6))}
                </text>
                {s.values.map((v, i) => {
                  if (!(v > 0)) return null;
                  const on = cur === null || cur === i;
                  return slot >= 22 ? (
                    <text
                      key={i}
                      x={cx(i)}
                      y={top + LANE / 2 + 1.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="800"
                      fill="currentColor"
                      opacity={on ? 0.95 : 0.4}
                    >
                      {fmt(v, dg)}
                    </text>
                  ) : (
                    <circle
                      key={i}
                      cx={cx(i)}
                      cy={top + (LANE - 4) / 2}
                      r={1.8 + Math.sqrt(v / (lmax || 1)) * Math.min(5, slot / 2 - 1.5)}
                      fill={s.color}
                      opacity={on ? 0.95 : 0.4}
                    />
                  );
                })}
              </g>
            );
          })}
          {pin !== null && (
            <rect
              x={cx(pin) - Math.max(16, slot / 2)}
              y={H - 20}
              width={Math.max(32, slot)}
              height={16}
              rx={3}
              fill="var(--color-primary, #10b981)"
            />
          )}
          {buckets.map((b, i) =>
            i % step === 0 || i === n - 1 || i === pin ? (
              <text
                key={b.startMs}
                x={cx(i)}
                y={H - 8}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight={i === pin ? 800 : undefined}
                fill={i === pin ? "var(--color-primary-foreground, #fff)" : "currentColor"}
                opacity={i === pin ? 1 : onDrill ? 0.85 : 0.6}
                textDecoration={onDrill ? "underline" : undefined}
                style={onDrill ? { cursor: "pointer" } : undefined}
                onClick={
                  onDrill
                    ? (e) => {
                        e.stopPropagation();
                        onDrill(i);
                      }
                    : undefined
                }
              >
                {b.label}
              </text>
            ) : null,
          )}
          {cur !== null && (
            <rect
              x={PAD.l + cur * slot}
              y={PAD.t}
              width={slot}
              height={ih}
              fill="currentColor"
              opacity=".07"
              rx="3"
            />
          )}
          {main
            .filter((s) => limitOf(s))
            .map((s) => {
              const lim = limitOf(s)!;
              const yy = y(lim.value);
              return (
                <g key={`l-${s.id}`}>
                  <line
                    x1={PAD.l}
                    x2={W - PAD.r}
                    y1={yy}
                    y2={yy}
                    stroke={s.color}
                    strokeDasharray="5 4"
                    strokeOpacity=".8"
                  />
                  <text
                    x={W - PAD.r - 2}
                    y={yy - 3}
                    textAnchor="end"
                    fontSize="10.5"
                    fontWeight="700"
                    fill={ink(s.color)}
                  >
                    {lim.label}
                  </text>
                </g>
              );
            })}
          {!cum &&
            main
              .filter((s) => s.type === "bar")
              .map((s, si, arr) => {
                const bw = Math.min(28, (slot * 0.64) / arr.length);
                const lim = limitOf(s);
                return s.values.map((v, i) => {
                  if (v <= 0) return null;
                  const x = cx(i) - (bw * arr.length) / 2 + si * bw;
                  const hh = Math.max(2, PAD.t + ih - y(v));
                  const over = lim && v > lim.value;
                  if (s.parts?.length && !over) {
                    let base = 0;
                    const segs = s.parts.filter((p) => (p.values[i] ?? 0) > 0);
                    return (
                      <g key={`${s.id}-${i}`} opacity={cur === null || cur === i ? 1 : 0.45}>
                        {segs.map((p, k) => {
                          const pv = p.values[i];
                          const y0 = y(base),
                            y1 = y(base + pv);
                          base += pv;
                          return (
                            <rect
                              key={p.key}
                              x={x + 1}
                              y={y1}
                              width={Math.max(2, bw - 2)}
                              height={Math.max(1.5, y0 - y1 - (k < segs.length - 1 ? 1 : 0))}
                              rx={k === segs.length - 1 ? Math.min(3, bw / 3) : 0}
                              fill={p.color}
                            />
                          );
                        })}
                      </g>
                    );
                  }
                  return (
                    <rect
                      key={`${s.id}-${i}`}
                      x={x + 1}
                      y={PAD.t + ih - hh}
                      width={Math.max(2, bw - 2)}
                      height={hh}
                      rx={Math.min(3, bw / 3)}
                      fill={over ? "var(--nv-red)" : s.color}
                      opacity={cur === null || cur === i ? 1 : 0.45}
                    />
                  );
                });
              })}
          {!cum &&
            slot >= 30 &&
            main
              .filter((s) => s.type === "bar")
              .map((s, si, arr) => {
                const bw = Math.min(28, (slot * 0.64) / arr.length);
                return s.values.map((v, i) =>
                  v > 0 ? (
                    <text
                      key={`t-${s.id}-${i}`}
                      x={cx(i) - (bw * arr.length) / 2 + si * bw + bw / 2}
                      y={y(v) - 4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="currentColor"
                      opacity={cur === null || cur === i ? 0.85 : 0.4}
                    >
                      {fmt(v, s.digits ?? 0)}
                    </text>
                  ) : null,
                );
              })}
          {!cum &&
            main
              .filter((s) => s.type === "bar" && s.agg === "sum")
              .slice(0, 1)
              .map((s) => {
                const filled = s.values.filter((v) => v > 0);
                if (filled.length < 2) return null;
                const avg = filled.reduce((a, b) => a + b, 0) / filled.length;
                const yy = y(avg);
                return (
                  <g key={`avg-${s.id}`}>
                    <line
                      x1={PAD.l}
                      x2={W - PAD.r}
                      y1={yy}
                      y2={yy}
                      stroke="currentColor"
                      strokeOpacity=".45"
                      strokeDasharray="3 4"
                    />
                  </g>
                );
              })}
          {cum &&
            main.filter(canCum).map((s) => {
              const c = cumOf(s).slice(0, nowIdx + 1);
              const pts: [number, number][] = c.map((v, i) => [cx(i), y(v)]);
              const k = Math.min(cur ?? nowIdx, nowIdx);
              const line = steps(pts, slot);
              const x0 = PAD.l,
                x1 = cx(c.length - 1) + slot / 2;
              return (
                <g key={`cum-${s.id}`}>
                  <path
                    d={`${line} L${x1},${PAD.t + ih} L${x0},${PAD.t + ih} Z`}
                    fill={s.color}
                    opacity=".1"
                  />
                  <path
                    d={line}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.25"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={cx(k)}
                    cy={y(c[k] ?? 0)}
                    r="4.5"
                    fill="var(--card, #fff)"
                    stroke={s.color}
                    strokeWidth="2.25"
                  />
                </g>
              );
            })}
          {main
            .filter((s) => s.type === "line")
            .map((s) => {
              const pts: [number, number][] = s.values.map((v, i) => [cx(i), y(v)]);
              // Contagens e notas são pontos distintos: linha reta, sem curva que inventa valores.
              // Só liga dias com registro: dia sem registro não vira queda para zero.
              let d = "";
              let pen = false;
              s.values.forEach((v, i) => {
                if (v > 0) {
                  d += `${pen ? "L" : "M"}${pts[i][0]},${pts[i][1]} `;
                  pen = true;
                } else pen = false;
              });
              return (
                <g key={s.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {s.values.map((v, i) =>
                    v > 0 ? (
                      <circle
                        key={i}
                        cx={pts[i][0]}
                        cy={pts[i][1]}
                        r={cur === i ? 5 : 3.5}
                        fill="var(--card, #fff)"
                        stroke={s.color}
                        strokeWidth="2.2"
                      />
                    ) : null,
                  )}
                </g>
              );
            })}
          {cur !== null && (
            <line
              x1={cx(cur)}
              x2={cx(cur)}
              y1={PAD.t}
              y2={PAD.t + ih + lanesH}
              stroke="currentColor"
              strokeOpacity=".3"
              strokeDasharray="2 3"
            />
          )}
        </svg>
      </div>
      {pin !== null && details && (
        <BucketPanel
          title={buckets[pin].long}
          detail={details(pin)}
          onClose={() => setPin(null)}
          onDrill={onDrill && n !== 24 ? () => onDrill(pin) : undefined}
        />
      )}
      {main.some((s) => s.parts?.length) && (
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
          {main
            .flatMap((s) => s.parts ?? [])
            .filter((p) => p.values.some((v) => v > 0))
            .map((p) => (
              <span key={p.key} className="inline-flex items-center gap-1">
                <i className="size-2 rounded-[2px]" style={{ background: p.color }} />
                {p.label}
                {cur !== null && p.values[cur] > 0 && (
                  <strong className="text-foreground tabular-nums">{fmt(p.values[cur])}</strong>
                )}
              </span>
            ))}
        </div>
      )}
      {!vis.length ? null : (
        <p className="mt-1 text-[10px] text-muted-foreground">
          {lanes.length
            ? `Barras: ${main[0]?.label.toLowerCase()} por intervalo. Faixa abaixo: ${lanes.map((l) => l.label.toLowerCase()).join(" e ")}. `
            : ""}
          Intervalos sem registro ficam vazios.
        </p>
      )}
    </div>
  );
}

const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Rio_Branco",
  }).format(t);

/** Registros de um intervalo fixado: hora exata, item e quantidade. */
function BucketPanel({
  title,
  detail,
  onClose,
  onDrill,
}: {
  title: string;
  detail: BucketDetail;
  onClose: () => void;
  onDrill?: () => void;
}) {
  return (
    <div
      className="mt-2 border border-border bg-muted/20 p-2.5"
      role="region"
      aria-label={`Registros de ${title}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold">Registros · {title}</p>
        <button
          type="button"
          onClick={onClose}
          className="h-7 px-2 text-[11px] font-semibold text-muted-foreground hover:bg-muted"
        >
          Fechar
        </button>
      </div>
      {detail.rows.length ? (
        <ul className="mt-1 max-h-48 divide-y divide-border overflow-y-auto overscroll-contain">
          {detail.rows.map((r, i) => (
            <li key={i} className="flex items-baseline gap-3 py-1.5 text-[12.5px]">
              <span className="w-12 shrink-0 font-mono font-bold tabular-nums">{hhmm(r.at)}</span>
              <span className="min-w-0 flex-1">
                {r.label}
                {r.note ? (
                  <span className="block text-[11px] text-muted-foreground">{r.note}</span>
                ) : null}
              </span>
              <b className="shrink-0 tabular-nums">{r.value}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Nenhum registro neste intervalo.</p>
      )}
      {detail.summary && <p className="mt-1 text-[11px] text-muted-foreground">{detail.summary}</p>}
      {onDrill && (
        <button
          type="button"
          onClick={onDrill}
          className="mt-2 h-9 w-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary hover:bg-primary/15"
        >
          Ver este dia hora a hora
        </button>
      )}
    </div>
  );
}
