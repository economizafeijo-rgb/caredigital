import { useEffect, useMemo, useRef, useState } from "react";
import { columnPath, runs, smoothPath } from "@/lib/chart";
import type { SleepSegment } from "@/lib/sleep-segments";
import { PillTabs } from "./PillTabs";

export type TimelineDay = {
  day: string;
  log?: { bed_at: string; wake_at: string };
  segs: SleepSegment[];
  night: number;
  total: number;
  score: number | null;
};

export const SLEEP_COLORS = { night: "#6366f1", back: "#0d9488", nap: "#d97706" } as const;
const KIND = { night: "Noite", back: "Voltou a dormir", nap: "Cochilo" } as const;
const ACRE = "-05:00";
const H = 3_600_000;
const GOAL = 8;
const tz = "America/Rio_Branco";
const clock = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(
    new Date(ms),
  );
const hm = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};
const short = (key: string) => key.slice(8, 10) + "/" + key.slice(5, 7);
const weekday = (key: string) =>
  new Date(`${key}T12:00:00Z`)
    .toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" })
    .replace(".", "");
const prevKey = (key: string) =>
  new Date(Date.parse(key + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
/** Hora do relógio para um número de horas contado desde as 18h da véspera. */
const since18 = (h: number) => {
  // Para baixo, como o relógio: 07:00:40 ainda é 07:00.
  const m = Math.floor(((18 + h) % 24) * 60 + 1e-6) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

type Piece = { id: string; kind: keyof typeof SLEEP_COLORS; a: number; b: number };
function piecesOf(d: TimelineDay): Piece[] {
  const origin = Date.parse(prevKey(d.day) + "T18:00:00" + ACRE);
  const out: Piece[] = [];
  const add = (id: string, kind: Piece["kind"], from: string, to: string) => {
    const a = Math.max(0, (Date.parse(from) - origin) / H);
    const b = Math.min(24, (Date.parse(to) - origin) / H);
    if (b > a) out.push({ id, kind, a, b });
  };
  if (d.log) add("night", "night", d.log.bed_at, d.log.wake_at);
  for (const s of d.segs) add(s.id, s.kind, s.start_at, s.end_at);
  return out;
}

type View = "duracao" | "horarios" | "nota" | "tabela";
const VIEWS: { value: View; label: string }[] = [
  { value: "duracao", label: "Duração" },
  { value: "horarios", label: "Horários" },
  { value: "nota", label: "Nota" },
  { value: "tabela", label: "Tabela" },
];

/**
 * Evolução do sono em três leituras do mesmo período: quanto dormiu, a que horas e a nota.
 * O dia sob o ponteiro (ou o escolhido) aparece por extenso no topo, sem balão por cima do gráfico.
 */
export function SleepTimeline({
  days,
  selected,
  onSelect,
  scoreLabel,
}: {
  days: TimelineDay[];
  selected: string | null;
  /** piece: "night" ou o id do registro clicado (volta a dormir / cochilo). */
  onSelect: (day: string, piece?: string) => void;
  scoreLabel: (s: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const [view, setView] = useState<View>("duracao");
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pieces = useMemo(() => days.map(piecesOf), [days]);
  const hasData = (i: number) => days[i].total > 0;
  const lastWithData = days.reduce((a, d, i) => (d.total > 0 ? i : a), days.length - 1);
  const chosen = days.findIndex((d) => d.day === selected);
  const at = Math.min(hover ?? (chosen >= 0 ? chosen : lastWithData), days.length - 1);
  const now = days[at];
  const dim = (i: number) => (chosen >= 0 && i !== chosen && i !== hover ? 0.38 : 1);

  const small = w < 480;
  const pad = { l: 38, r: small ? 6 : 46, t: 12, b: 24 };
  const plotH = small ? 190 : 200;
  const plotW = w - pad.l - pad.r;
  const col = plotW / Math.max(1, days.length);
  const barW = Math.max(4, Math.min(24, col - 2, col * 0.62));
  const cx = (i: number) => pad.l + col * i + col / 2;
  const every = Math.max(1, Math.ceil(38 / col));

  const nights = days.filter((d) => d.total > 0);
  const avgTotal = nights.length ? mean(nights.map((d) => d.total)) : null;
  const beds = pieces.flatMap((p) => p.filter((x) => x.kind === "night").map((x) => x.a));
  const wakes = pieces.flatMap((p) => p.filter((x) => x.kind === "night").map((x) => x.b));
  const all = pieces.flat();

  // Cada leitura tem a própria escala vertical; nunca duas no mesmo desenho.
  const scale = (() => {
    if (view === "horarios" && all.length) {
      const lo = Math.max(0, Math.floor(Math.min(...all.map((p) => p.a)) - 0.5));
      const hi = Math.min(24, Math.ceil(Math.max(...all.map((p) => p.b)) + 0.5));
      const step = hi - lo > 14 ? 4 : hi - lo > 7 ? 2 : 1;
      const first = Math.ceil((lo + 18) / step) * step - 18;
      const ticks: number[] = [];
      for (let t = first; t <= hi; t += step) ticks.push(t);
      return {
        y: (v: number) => pad.t + ((v - lo) / (hi - lo)) * plotH,
        ticks,
        name: (t: number) => since18(t).slice(0, 2) + "h",
      };
    }
    if (view === "nota")
      return {
        y: (v: number) => pad.t + plotH - (v / 100) * plotH,
        ticks: [0, 25, 50, 75, 100],
        name: (t: number) => String(t),
      };
    const top = Math.max(10, Math.ceil(Math.max(0, ...days.map((d) => d.total)) / 2) * 2);
    return {
      y: (v: number) => pad.t + plotH - (v / top) * plotH,
      ticks: Array.from({ length: top / 2 + 1 }, (_, i) => i * 2),
      name: (t: number) => `${t}h`,
    };
  })();
  const { y } = scale;

  const locate = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return null;
    const i = Math.floor((clientX - r.left - pad.l) / col);
    return i >= 0 && i < days.length ? i : null;
  };
  const step = (d: number) => {
    const i = Math.max(0, Math.min(days.length - 1, at + d));
    setHover(i);
  };

  const guide = (v: number, text: string, dash = "4 4") => (
    <g className="pointer-events-none">
      <line
        x1={pad.l}
        x2={w - pad.r}
        y1={y(v)}
        y2={y(v)}
        stroke="var(--muted-foreground)"
        strokeWidth={1}
        strokeDasharray={dash}
      />
      <text
        x={small ? w - pad.r : w - pad.r + 6}
        y={small ? y(v) - 4 : y(v) + 3.5}
        textAnchor={small ? "end" : "start"}
        fontSize="10.5"
        fontWeight="600"
        fill="var(--foreground)"
        stroke="var(--card)"
        strokeWidth={3}
        paintOrder="stroke"
      >
        {text}
      </text>
    </g>
  );

  /** Início e fim da barra escolhida, escritos na própria barra. */
  const marks = (list: Piece[]) => {
    const main = list.find((p) => p.kind === "night") ?? list[0];
    if (!main) return null;
    const tag = (text: string, ty: number) => {
      const tw = text.length * 6.4 + 14;
      const x = Math.max(pad.l, Math.min(w - pad.r - tw, cx(chosen) - tw / 2));
      return (
        <g className="nv-sleep-tag" transform={`translate(${x} ${ty})`}>
          <rect width={tw} height={20} rx={7} />
          <text x={tw / 2} y={14} textAnchor="middle">
            {text}
          </text>
        </g>
      );
    };
    const top = pad.t - 10;
    if (view === "horarios")
      return (
        <g className="pointer-events-none">
          {tag(since18(main.a), Math.max(top, y(main.a) - 23))}
          {tag(since18(main.b), Math.min(pad.t + plotH - 18, y(main.b) + 3))}
        </g>
      );
    return (
      <g className="pointer-events-none">
        {tag(`${since18(main.a)} às ${since18(main.b)}`, Math.max(top, y(days[chosen].total) - 24))}
      </g>
    );
  };
  const scorePts = days.map((d, i) => (d.score === null ? null : { x: cx(i), y: y(d.score), i }));
  const nap = (d: TimelineDay) => Math.max(0, d.total - d.night);
  const split = (i: number) => {
    const sum = (k: Piece["kind"]) =>
      pieces[i].filter((p) => p.kind === k).reduce((a, p) => a + p.b - p.a, 0);
    const back = Math.min(days[i].night, sum("back"));
    return [
      ["night", days[i].night - back],
      ["back", back],
      ["nap", nap(days[i])],
    ] as [Piece["kind"], number][];
  };

  const facts: [string, string][] = [
    ["Noite", hasData(at) ? hm(now.night) : "—"],
    [
      "Dormiu e acordou",
      now.log
        ? `${clock(Date.parse(now.log.bed_at))} – ${clock(Date.parse(now.log.wake_at))}`
        : "—",
    ],
    ["Cochilo", nap(now) > 0.01 ? hm(nap(now)) : "—"],
    ["Nota", now.score === null ? "—" : `${now.score} · ${scoreLabel(now.score)}`],
  ];

  return (
    <div className="select-none">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-1.5" aria-live="polite">
          <p className="leading-none">
            <span className="block text-[11.5px] font-medium text-muted-foreground">
              {weekday(now.day)}, {short(now.day)}
            </span>
            <strong className="mt-1 block font-display text-2xl font-extrabold tabular-nums tracking-tight">
              {hasData(at) ? hm(now.total) : "Sem registro"}
            </strong>
          </p>
          <dl className="flex flex-wrap gap-x-5 gap-y-1">
            {facts.map(([k, v]) => (
              <div key={k} className="leading-tight">
                <dt className="text-[11px] text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 text-[13px] font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <PillTabs value={view} onChange={setView} options={VIEWS} label="Leitura do gráfico" />
      </div>

      <div ref={box} className="relative mt-2">
        {view === "tabela" ? (
          <div className="max-h-60 overflow-auto rounded-xl border border-border">
            <table className="w-full text-left text-[12.5px] tabular-nums">
              <thead className="sticky top-0 bg-muted text-[11px] text-muted-foreground">
                <tr>
                  {["Dia", "Dormiu", "Acordou", "Noite", "Cochilo", "Total", "Nota"].map((t) => (
                    <th key={t} scope="col" className="px-2.5 py-1.5 font-semibold">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days
                  .slice()
                  .reverse()
                  .map((d) => (
                    <tr
                      key={d.day}
                      onClick={() => d.total > 0 && onSelect(d.day)}
                      className={`border-t border-border ${d.total > 0 ? "cursor-pointer hover:bg-muted/60" : "text-muted-foreground"} ${d.day === selected ? "bg-muted" : ""}`}
                    >
                      <td className="px-2.5 py-1.5 font-semibold">{short(d.day)}</td>
                      <td className="px-2.5">{d.log ? clock(Date.parse(d.log.bed_at)) : "—"}</td>
                      <td className="px-2.5">{d.log ? clock(Date.parse(d.log.wake_at)) : "—"}</td>
                      <td className="px-2.5">{d.night ? hm(d.night) : "—"}</td>
                      <td className="px-2.5">{nap(d) > 0.01 ? hm(nap(d)) : "—"}</td>
                      <td className="px-2.5 font-semibold">{d.total ? hm(d.total) : "—"}</td>
                      <td className="px-2.5">{d.score ?? "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <svg
            key={view}
            width={w}
            height={pad.t + plotH + pad.b}
            role="slider"
            tabIndex={0}
            aria-label="Sono por dia. Use as setas para trocar de dia e Enter para abrir."
            aria-valuemin={0}
            aria-valuemax={days.length - 1}
            aria-valuenow={at}
            aria-valuetext={`${short(now.day)}: ${hasData(at) ? hm(now.total) : "sem registro"}`}
            className="block touch-pan-y rounded-lg outline-offset-2"
            style={{ cursor: "pointer" }}
            onPointerMove={(e) => setHover(locate(e.clientX))}
            onPointerDown={(e) => setHover(locate(e.clientX))}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
            onBlur={() => setHover(null)}
            onClick={(e) => {
              const i = locate(e.clientX);
              if (i !== null && hasData(i)) onSelect(days[i].day);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") step(-1);
              else if (e.key === "ArrowRight") step(1);
              else if (e.key === "Enter" && hasData(at)) onSelect(now.day);
              else return;
              e.preventDefault();
            }}
          >
            <defs>
              <linearGradient id="nv-sleep-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={SLEEP_COLORS.night} stopOpacity="0.28" />
                <stop offset="1" stopColor={SLEEP_COLORS.night} stopOpacity="0" />
              </linearGradient>
            </defs>
            <rect
              x={pad.l + col * at}
              y={pad.t}
              width={col}
              height={plotH}
              rx={6}
              fill="var(--foreground)"
              opacity={0.06}
            />
            {scale.ticks.map((t) => (
              <g key={t}>
                <line
                  x1={pad.l}
                  x2={w - pad.r}
                  y1={y(t)}
                  y2={y(t)}
                  stroke="var(--border)"
                  strokeWidth={1}
                />
                <text
                  x={pad.l - 8}
                  y={y(t) + 3.5}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="var(--muted-foreground)"
                  className="tabular-nums"
                >
                  {scale.name(t)}
                </text>
              </g>
            ))}

            {view === "duracao" && (
              <>
                {/* Faixa recomendada para adultos. */}
                <rect
                  x={pad.l}
                  width={plotW}
                  y={y(9)}
                  height={y(7) - y(9)}
                  fill={SLEEP_COLORS.night}
                  opacity={0.1}
                />
                {days.map((d, i) => {
                  const parts = split(i).filter(([, v]) => v > 0.01);
                  let base = 0;
                  return (
                    <g
                      key={d.day}
                      className="nv-col-grow"
                      style={{ animationDelay: `${i * 18}ms` }}
                      fillOpacity={dim(i)}
                    >
                      {parts.map(([k, v], j) => {
                        const y1 = y(base) - (j ? 2 : 0);
                        base += v;
                        const height = Math.max(1, y1 - y(base));
                        return j === parts.length - 1 ? (
                          <path
                            key={k}
                            d={columnPath(cx(i) - barW / 2, y1 - height, barW, height)}
                            fill={SLEEP_COLORS[k]}
                          />
                        ) : (
                          <rect
                            key={k}
                            x={cx(i) - barW / 2}
                            y={y1 - height}
                            width={barW}
                            height={height}
                            fill={SLEEP_COLORS[k]}
                          />
                        );
                      })}
                    </g>
                  );
                })}
                {guide(GOAL, small ? "meta 8h" : "meta")}
                {!small &&
                  avgTotal !== null &&
                  Math.abs(y(avgTotal) - y(GOAL)) > 13 &&
                  guide(avgTotal, "média", "1 4")}
              </>
            )}

            {view === "horarios" && (
              <>
                {days.map((d, i) => (
                  <g
                    key={d.day}
                    className="nv-col-fade"
                    style={{ animationDelay: `${i * 18}ms` }}
                    fillOpacity={dim(i)}
                  >
                    {pieces[i].map((p) => (
                      <rect
                        key={p.id}
                        x={cx(i) - barW / 2}
                        y={y(p.a)}
                        width={barW}
                        height={Math.max(4, y(p.b) - y(p.a))}
                        rx={Math.min(4, barW / 2)}
                        fill={SLEEP_COLORS[p.kind]}
                        stroke="var(--card)"
                        strokeWidth={1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(d.day, p.id);
                        }}
                      />
                    ))}
                  </g>
                ))}
                {beds.length > 1 && guide(mean(beds), since18(mean(beds)))}
                {wakes.length > 1 && guide(mean(wakes), since18(mean(wakes)))}
              </>
            )}

            {view === "nota" && (
              <>
                {runs(scorePts).map((run) => (
                  <g key={run[0].i}>
                    {run.length > 1 && (
                      <path
                        d={`${smoothPath(run)}L${run[run.length - 1].x},${y(0)}L${run[0].x},${y(0)}Z`}
                        fill="url(#nv-sleep-area)"
                      />
                    )}
                    <path
                      d={smoothPath(run)}
                      fill="none"
                      stroke={SLEEP_COLORS.night}
                      strokeWidth={2}
                      strokeLinecap="round"
                      pathLength={1}
                      className="nv-draw"
                    />
                  </g>
                ))}
                {guide(70, small ? "boa a partir de 70" : "boa")}
                {scorePts.map(
                  (p) =>
                    p && (
                      <circle
                        key={p.i}
                        cx={p.x}
                        cy={p.y}
                        r={p.i === at ? 6 : 4}
                        fill={SLEEP_COLORS.night}
                        stroke="var(--card)"
                        strokeWidth={2}
                      />
                    ),
                )}
              </>
            )}

            {chosen >= 0 && view !== "nota" && marks(pieces[chosen])}
            {days.map((d, i) =>
              (days.length - 1 - i) % every === 0 ? (
                <text
                  key={d.day}
                  x={cx(i)}
                  y={pad.t + plotH + 16}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={i === at ? 700 : 500}
                  fill={i === at ? "var(--foreground)" : "var(--muted-foreground)"}
                  className="tabular-nums"
                >
                  {short(d.day)}
                </text>
              ) : null,
            )}
          </svg>
        )}
      </div>

      {(view === "duracao" || view === "horarios") && (
        <ul className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground">
          {(Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => (
            <li key={k} className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-[3px]" style={{ background: SLEEP_COLORS[k] }} />
              {KIND[k]}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5">
            {view === "duracao" ? (
              <>
                <i
                  className="h-2.5 w-4 rounded-[3px]"
                  style={{ background: SLEEP_COLORS.night, opacity: 0.22 }}
                />
                Faixa de 7 a 9 h
              </>
            ) : (
              "Linhas tracejadas: hora média de dormir e de acordar"
            )}
          </li>
        </ul>
      )}
    </div>
  );
}
