import { useEffect, useId, useMemo, useRef, useState } from "react";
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
};

export type DetailRow = { at: number; label: string; value: string; note?: string };
export type BucketDetail = { rows: DetailRow[]; summary?: string };

const PAD = { l: 40, r: 40, t: 26, b: 28 };

const nice = (max: number) => {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};
const fmt = (v: number, d = 0) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** Curva suave (Catmull-Rom convertida em Bézier) por pontos. */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    // Mantém as curvas entre os dois pontos vizinhos: sem "barriga" abaixo de zero nem acima do pico.
    const lo = Math.min(p1[1], p2[1]);
    const hi = Math.max(p1[1], p2[1]);
    const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, clamp(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, clamp(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** Gráfico interativo: barras e linhas com dois eixos, cursor, resumo do período e séries ligáveis. */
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
  const uid = useId().replace(/:/g, "");
  const [off, setOff] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState<number | null>(null);
  const [pin, setPin] = useState<number | null>(null);
  const n = buckets.length;
  const cur = pick ?? pin;
  // Linha de progresso (acumulado) por padrão no dia, onde há 24 intervalos.
  const [cum, setCum] = useState(n === 24);
  const cumOf = (s: ChartSeries) => {
    let t = 0;
    return s.values.map((v) => (t += v));
  };
  const canCum = (s: ChartSeries) => s.type === "bar" && s.agg === "sum";
  const vis = series.filter((s) => !off.has(s.id));
  // A largura do desenho acompanha a do cartão: o gráfico mantém texto e altura compactos em qualquer tela.
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(360);
  const H = W > 560 ? 200 : 230;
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
  const ih = H - PAD.t - PAD.b;
  const slot = iw / Math.max(1, n);
  const cx = (i: number) => PAD.l + (i + 0.5) * slot;

  const scale = useMemo(() => {
    const max = (ax: "a" | "b") => {
      const list = vis.filter((s) => (s.axis ?? "a") === ax);
      const top = Math.max(
        0,
        ...list.flatMap((s) => [...(cum && canCum(s) ? cumOf(s) : s.values), s.limit?.value ?? 0]),
      );
      return { has: list.length > 0, max: nice(top * 1.08) };
    };
    return { a: max("a"), b: max("b") };
  }, [vis, cum]);
  const y = (v: number, ax: "a" | "b") => PAD.t + ih - (v / scale[ax].max) * ih;
  // Se só o eixo b estiver ligado, ele vira o esquerdo.
  const leftAxis: "a" | "b" = scale.a.has ? "a" : "b";
  const showRight = scale.a.has && scale.b.has;
  const step = Math.ceil(n / 8);
  const axisUnit = (ax: "a" | "b") => vis.find((s) => (s.axis ?? "a") === ax)?.unit ?? "";
  const axisColor = (ax: "a" | "b") =>
    vis.find((s) => (s.axis ?? "a") === ax)?.color ?? "currentColor";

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
    <div className="rounded-3xl border border-border bg-card p-3.5 shadow-sm sm:p-4">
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
        <div className="mb-2 inline-flex border border-border text-[11px] font-semibold">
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
        className="mb-1 min-h-[3.4rem] border-l-2 border-primary/60 bg-muted/30 px-3 py-1.5"
        aria-live="polite"
      >
        <p className="text-[11px] font-semibold text-muted-foreground">
          {cur !== null
            ? buckets[cur].long
            : "Total do período · toque no gráfico para ver cada intervalo; clique para fixar e ver os registros"}
        </p>
        <div className="mt-0.5 flex flex-wrap gap-x-5 gap-y-0.5">
          {vis.map((s) => {
            const v = cur !== null ? s.values[cur] : summary(s);
            const dg = s.digits ?? (s.unit === "g" ? 1 : 0);
            return (
              <span key={s.id} className="flex items-baseline gap-1 tabular-nums">
                <i className="size-2 self-center rounded-full" style={{ background: s.color }} />
                <b className="text-base font-extrabold leading-tight">{fmt(v, dg)}</b>
                <span className="text-[11px] text-muted-foreground">
                  {s.unit}
                  {cur === null && s.agg === "avg" ? " (média)" : ""}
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
          className="w-full touch-pan-y select-none outline-none"
          role="img"
          tabIndex={0}
          aria-label={`${title ?? "Gráfico"}. Use as setas para navegar pelos intervalos.`}
          onPointerMove={move}
          onPointerDown={move}
          onClick={click}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPick(null)}
          onKeyDown={key}
        >
          <defs>
            {series.map((s) => (
              <linearGradient key={s.id} id={`${uid}-${s.id}`} x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={s.color}
                  stopOpacity={s.type === "bar" ? 0.95 : 0.35}
                />
                <stop offset="100%" stopColor={s.color} stopOpacity={s.type === "bar" ? 0.55 : 0} />
              </linearGradient>
            ))}
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const ax = leftAxis;
            const yy = PAD.t + ih - f * ih;
            return (
              <g key={f}>
                <line
                  x1={PAD.l}
                  x2={W - PAD.r}
                  y1={yy}
                  y2={yy}
                  stroke="currentColor"
                  strokeOpacity={f === 0 ? 0.3 : 0.1}
                />
                <text
                  x={PAD.l - 5}
                  y={yy + 3}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="currentColor"
                  opacity=".55"
                >
                  {fmt(scale[ax].max * f, scale[ax].max < 10 ? 1 : 0)}
                </text>
                {showRight && (
                  <text
                    x={W - PAD.r + 5}
                    y={yy + 3}
                    fontSize="10.5"
                    fill="currentColor"
                    opacity=".55"
                  >
                    {fmt(scale.b.max * f, scale.b.max < 10 ? 1 : 0)}
                  </text>
                )}
              </g>
            );
          })}
          {scale.a.has || scale.b.has ? (
            <g fontSize="10" fontWeight="700">
              <text x={PAD.l - 5} y={PAD.t - 11} textAnchor="end" fill={axisColor(leftAxis)}>
                {axisUnit(leftAxis)}
              </text>
              {showRight && (
                <text x={W - PAD.r + 5} y={PAD.t - 11} fill={axisColor("b")}>
                  {axisUnit("b")}
                </text>
              )}
            </g>
          ) : null}
          {buckets.map((b, i) =>
            i % step === 0 || i === n - 1 ? (
              <text
                key={b.startMs}
                x={cx(i)}
                y={H - 9}
                textAnchor="middle"
                fontSize="10.5"
                fill="currentColor"
                opacity={onDrill ? 0.85 : 0.55}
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
          {vis
            .filter((s) => s.limit)
            .map((s) => {
              const ax = s.axis ?? "a";
              const yy = y(s.limit!.value, ax);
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
                    fill={s.color}
                  >
                    {s.limit!.label}
                  </text>
                </g>
              );
            })}
          {vis
            .filter((s) => s.type === "bar")
            .map((s, si, arr) => {
              const ax = s.axis ?? "a";
              const bw = Math.min(26, (slot * (n > 14 ? 0.56 : 0.7)) / arr.length);
              return s.values.map((v, i) => {
                if (v <= 0) return null;
                const x = cx(i) - (bw * arr.length) / 2 + si * bw;
                const hh = PAD.t + ih - y(v, ax);
                const over = s.limit && v > s.limit.value;
                return (
                  <rect
                    key={`${s.id}-${i}`}
                    x={x + 0.5}
                    y={y(v, ax)}
                    width={Math.max(1.5, bw - 1)}
                    height={hh}
                    rx={Math.min(4, bw / 2)}
                    fill={over ? "#ef4444" : `url(#${uid}-${s.id})`}
                    opacity={(cum && canCum(s) ? 0.45 : 1) * (cur === null || cur === i ? 1 : 0.55)}
                  />
                );
              });
            })}
          {!cum &&
            slot >= 30 &&
            vis
              .filter((s) => s.type === "bar")
              .map((s, si, arr) => {
                const ax = s.axis ?? "a";
                const bw = Math.min(26, (slot * (n > 14 ? 0.56 : 0.7)) / arr.length);
                return s.values.map((v, i) =>
                  v > 0 ? (
                    <text
                      key={`t-${s.id}-${i}`}
                      x={cx(i) - (bw * arr.length) / 2 + si * bw + bw / 2}
                      y={y(v, ax) - 4}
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
            vis
              .filter((s) => s.type === "bar" && s.agg === "sum")
              .slice(0, 1)
              .map((s) => {
                const filled = s.values.filter((v) => v > 0);
                if (filled.length < 2) return null;
                const avg = filled.reduce((a, b) => a + b, 0) / filled.length;
                const yy = y(avg, s.axis ?? "a");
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
                    <text
                      x={PAD.l + 3}
                      y={yy - 3}
                      fontSize="9.5"
                      fontWeight="700"
                      fill="currentColor"
                      opacity=".6"
                    >
                      média {fmt(avg, s.digits ?? 0)} {s.unit}
                    </text>
                  </g>
                );
              })}
          {cum &&
            vis.filter(canCum).map((s) => {
              const ax = s.axis ?? "a";
              const c = cumOf(s);
              const pts: [number, number][] = c.map((v, i) => [cx(i), y(v, ax)]);
              const last = c[c.length - 1] ?? 0;
              return (
                <g key={`cum-${s.id}`}>
                  <path
                    d={`${smooth(pts)} L${cx(n - 1)},${PAD.t + ih} L${cx(0)},${PAD.t + ih} Z`}
                    fill={s.color}
                    opacity=".12"
                  />
                  <path
                    d={smooth(pts)}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={cx(cur ?? n - 1)}
                    cy={y(c[cur ?? n - 1] ?? last, ax)}
                    r="5"
                    fill="var(--card, #fff)"
                    stroke={s.color}
                    strokeWidth="2.5"
                  />
                </g>
              );
            })}
          {vis
            .filter((s) => s.type === "line")
            .map((s) => {
              const ax = s.axis ?? "a";
              const pts: [number, number][] = s.values.map((v, i) => [cx(i), y(v, ax)]);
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
              y2={PAD.t + ih}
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
      {!vis.length ? null : (
        <p className="mt-1 text-[10px] text-muted-foreground">
          Barras mostram a quantidade registrada em cada intervalo; pontos ligados mostram a
          contagem. Intervalos sem registro ficam vazios, não valem zero.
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
        <ul className="mt-1 divide-y divide-border">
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
