import { ink } from "@/lib/ink";
import { useChartHeight } from "@/hooks/use-chart-height";
import { useEffect, useMemo, useRef, useState } from "react";
import { useKept } from "@/lib/use-kept";
import { Droplets, Waves } from "lucide-react";
import type { Bucket } from "@/lib/health-ranges";

const IN = "#0ea5e9";
const OUT = "#f59e0b";
const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");
const sgn = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(Math.abs(v))}`;

type Liquid = { at: string; v: number };
type Urine = { at: string; ml: number | null };

function niceMax(v: number) {
  if (v <= 0) return 100;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/**
 * Quanto entrou (líquidos) e quanto saiu (urina) ao longo do período.
 * "Acumulado" soma ao longo do período e sombreia a diferença; o outro modo mostra cada hora ou dia.
 */
export function FlowChart({
  buckets,
  liquids,
  urine,
  title = "Líquido ingerido × urinado",
  hint,
}: {
  buckets: Bucket[];
  liquids: Liquid[];
  urine: Urine[];
  title?: string;
  hint?: string;
}) {
  const daily = buckets.length > 0 && buckets[0].endMs - buckets[0].startMs > 2 * 3_600_000;
  // Em vários dias o que interessa é comparar um com o outro; no dia, é ver a soma crescer.
  const [mode, setMode] = useState<"acum" | "bar">(daily ? "bar" : "acum");
  const [hide, setHide] = useState<"in" | "out" | null>(null);
  const { value: hover, peek: setHover, toggle } = useKept<number>();
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const now = Date.now();
  const rows = useMemo(() => {
    const out = buckets.map((b) => ({ b, inMl: 0, outMl: 0, trips: 0, tripsMl: 0 }));
    const find = (t: number) => out.find((r) => t >= r.b.startMs && t < r.b.endMs);
    for (const l of liquids) {
      const r = find(Date.parse(l.at));
      if (r) r.inMl += l.v || 0;
    }
    for (const u of urine) {
      const r = find(Date.parse(u.at));
      if (!r) continue;
      r.trips += 1;
      if ((u.ml ?? 0) > 0) {
        r.outMl += u.ml as number;
        r.tripsMl += 1;
      }
    }
    let ci = 0;
    let co = 0;
    return out.map((r) => {
      ci += r.inMl;
      co += r.outMl;
      return { ...r, cumIn: ci, cumOut: co, future: r.b.startMs > now };
    });
  }, [buckets, liquids, urine, now]);

  const totalIn = rows.reduce((a, r) => a + r.inMl, 0);
  const totalOut = rows.reduce((a, r) => a + r.outMl, 0);
  const trips = rows.reduce((a, r) => a + r.trips, 0);
  const diff = totalIn - totalOut;
  const n = rows.length;
  const H = useChartHeight(190);
  const PAD = { l: 38, r: 10, t: 10, b: 22 };
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const maxV = niceMax(
    mode === "acum"
      ? Math.max(hide === "in" ? 0 : totalIn, hide === "out" ? 0 : totalOut)
      : Math.max(
          1,
          ...rows.map((r) => Math.max(hide === "in" ? 0 : r.inMl, hide === "out" ? 0 : r.outMl)),
        ),
  );
  const y = (v: number) => PAD.t + ph * (1 - v / maxV);
  const slot = pw / Math.max(1, n);
  const xMid = (i: number) => PAD.l + slot * (i + 0.5);
  const xEnd = (i: number) => PAD.l + slot * (i + 1);
  const lastPast = rows.reduce((a, r, i) => (r.future ? a : i), -1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxV * f);
  const every = Math.max(1, Math.ceil(n / 8));

  // Linha acumulada: começa em zero no início do período, termina na última coluna já vivida.
  const pts = (key: "cumIn" | "cumOut") => [
    `${PAD.l},${y(0)}`,
    ...rows.slice(0, lastPast + 1).map((r, i) => `${xEnd(i).toFixed(1)},${y(r[key]).toFixed(1)}`),
  ];
  const lineIn = pts("cumIn");
  const lineOut = pts("cumOut");
  const gap = [...lineIn, ...[...lineOut].reverse()].join(" ");

  const sel = hover !== null ? (rows[hover] ?? null) : null;
  const slotAt = (clientX: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const i = Math.floor((x - PAD.l) / slot);
    return i < 0 || i >= n ? null : i;
  };
  const pointer = (clientX: number, svg: SVGSVGElement) => setHover(slotAt(clientX, svg));
  const bw = Math.max(2, Math.min(18, slot / 2 - 2));

  return (
    <section className="nv-flow border border-border bg-card p-3 shadow-card" aria-label={title}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-44">
          <h3 className="text-sm font-bold">{title}</h3>
          <p className="text-xs text-muted-foreground">
            {hint ?? "O que entrou na sua conta de água e o que saiu pela urina."}
          </p>
        </div>
        <div role="tablist" className="flex border border-border">
          {(
            [
              ["bar", daily ? "Por período" : "Por hora"],
              ["acum", "Acumulado"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={`px-2.5 py-1 text-[11px] font-semibold ${mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <button
          type="button"
          aria-pressed={hide !== "in"}
          title="Mostrar ou esconder no gráfico"
          onClick={() => setHide(hide === "in" ? null : "in")}
          className="nv-flow-tile"
          style={{ "--c": IN } as React.CSSProperties}
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Droplets size={11} style={{ color: ink(IN) }} /> Ingerido
          </div>
          <div className="text-[17px] font-extrabold tabular-nums leading-tight">
            {nf(totalIn)}
            <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">ml</span>
          </div>
        </button>
        <button
          type="button"
          aria-pressed={hide !== "out"}
          title="Mostrar ou esconder no gráfico"
          onClick={() => setHide(hide === "out" ? null : "out")}
          className="nv-flow-tile"
          style={{ "--c": OUT } as React.CSSProperties}
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Waves size={11} style={{ color: ink(OUT) }} /> Urinado
          </div>
          <div className="text-[17px] font-extrabold tabular-nums leading-tight">
            {nf(totalOut)}
            <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">ml</span>
          </div>
          <div className="text-[10px] text-muted-foreground">
            {trips} {trips === 1 ? "ida" : "idas"}
          </div>
        </button>
        <div className="nv-flow-tile" style={{ "--c": "#8b5cf6" } as React.CSSProperties}>
          <div className="text-[10px] font-semibold text-muted-foreground">Diferença</div>
          <div className="text-[17px] font-extrabold tabular-nums leading-tight">
            {sgn(diff)}
            <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">ml</span>
          </div>
          <div className="text-[10px] text-muted-foreground">
            {totalIn > 0 && totalOut > 0
              ? `saiu ${Math.round((totalOut / totalIn) * 100)}%`
              : "entrou − saiu"}
          </div>
        </div>
      </div>

      <div className="mt-2 min-h-[32px] text-xs tabular-nums" aria-live="polite">
        {sel ? (
          <>
            <b>{sel.b.long}</b> <span style={{ color: ink(IN) }}>entrou {nf(sel.inMl)} ml</span> ·{" "}
            <span style={{ color: ink(OUT) }}>saiu {nf(sel.outMl)} ml</span> · {sel.trips}{" "}
            {sel.trips === 1 ? "ida" : "idas"}
            {mode === "acum" && !sel.future && (
              <span className="block text-muted-foreground">
                até aqui: {nf(sel.cumIn)} ml entrou, {nf(sel.cumOut)} ml saiu, diferença{" "}
                {sgn(sel.cumIn - sel.cumOut)} ml
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">
            Toque no gráfico para fixar a leitura de {daily ? "um período" : "uma hora"}.
          </span>
        )}
      </div>

      <div ref={boxRef}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          height={H}
          role="img"
          aria-label="Ingerido e urinado"
          className="touch-pan-y select-none"
          onPointerMove={(e) => pointer(e.clientX, e.currentTarget)}
          onPointerDown={(e) => pointer(e.clientX, e.currentTarget)}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const i = slotAt(e.clientX, e.currentTarget);
            if (i !== null) toggle(i);
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y(t)}
                y2={y(t)}
                stroke="currentColor"
                opacity={t === 0 ? 0.25 : 0.08}
              />
              <text
                x={PAD.l - 5}
                y={y(t) + 3}
                textAnchor="end"
                fontSize={9.5}
                className="fill-muted-foreground"
              >
                {nf(t)}
              </text>
            </g>
          ))}
          {hover !== null && (
            <rect
              x={PAD.l + slot * hover}
              y={PAD.t}
              width={slot}
              height={ph}
              fill="currentColor"
              opacity={0.07}
            />
          )}

          {mode === "acum" ? (
            <>
              {lastPast >= 0 && !hide && <polygon points={gap} fill="#8b5cf6" opacity={0.16} />}
              {lastPast >= 0 && hide && (
                <polygon
                  points={[...(hide === "in" ? lineOut : lineIn), `${xEnd(lastPast)},${y(0)}`].join(
                    " ",
                  )}
                  fill={hide === "in" ? OUT : IN}
                  opacity={0.14}
                />
              )}
              {lastPast >= 0 && (
                <>
                  <polyline
                    opacity={hide === "in" ? 0 : 1}
                    points={lineIn.join(" ")}
                    fill="none"
                    stroke={IN}
                    strokeWidth={2.4}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  <polyline
                    opacity={hide === "out" ? 0 : 1}
                    points={lineOut.join(" ")}
                    fill="none"
                    stroke={OUT}
                    strokeWidth={2.4}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </>
              )}
              {rows.map((r, i) =>
                r.future ? null : (
                  <g key={i}>
                    {r.inMl > 0 && hide !== "in" && (
                      <circle
                        cx={xEnd(i)}
                        cy={y(r.cumIn)}
                        r={3}
                        fill={IN}
                        stroke="var(--card, #fff)"
                        strokeWidth={1.5}
                      />
                    )}
                    {r.outMl > 0 && hide !== "out" && (
                      <circle
                        cx={xEnd(i)}
                        cy={y(r.cumOut)}
                        r={3}
                        fill={OUT}
                        stroke="var(--card, #fff)"
                        strokeWidth={1.5}
                      />
                    )}
                  </g>
                ),
              )}
            </>
          ) : (
            rows.map((r, i) => (
              <g key={i}>
                <rect
                  x={xMid(i) - bw - 0.5}
                  y={y(r.inMl)}
                  width={bw}
                  height={hide === "in" ? 0 : Math.max(0, y(0) - y(r.inMl))}
                  rx={Math.min(4, bw / 2)}
                  fill={IN}
                  opacity={r.future ? 0.3 : 1}
                />
                <rect
                  x={xMid(i) + 0.5}
                  y={y(r.outMl)}
                  width={bw}
                  height={hide === "out" ? 0 : Math.max(0, y(0) - y(r.outMl))}
                  rx={Math.min(4, bw / 2)}
                  fill={OUT}
                  opacity={r.future ? 0.3 : 1}
                />
              </g>
            ))
          )}

          {rows.map((r, i) =>
            i % every === 0 ? (
              <text
                key={i}
                x={xMid(i)}
                y={H - 6}
                textAnchor="middle"
                fontSize={9.5}
                className="fill-muted-foreground"
              >
                {r.b.label}
              </text>
            ) : null,
          )}
        </svg>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <i className="h-0.5 w-4 rounded" style={{ background: IN }} /> Ingerido
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="h-0.5 w-4 rounded" style={{ background: OUT }} /> Urinado
        </span>
        {mode === "acum" && (
          <span className="inline-flex items-center gap-1">
            <i className="size-2 rounded-sm bg-violet-500/40" /> Diferença (suor, respiração e o que
            ficou no corpo)
          </span>
        )}
      </div>
    </section>
  );
}
