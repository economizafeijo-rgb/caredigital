import { useChartHeight } from "@/hooks/use-chart-height";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { acreDateKey } from "@/lib/acre-time";
import { changeText, dayText, kgText, monthShort, monthText, signed } from "@/lib/weight-format";
import { lastOfWeek, monthlyChange, weekdayPattern, type Weighing } from "@/lib/weight-journey";
import { weightVariation } from "@/lib/weight-variation";
import { CountText } from "./CountText";
import { PillTabs } from "./PillTabs";

const DOWN = "#10b981";
const UP = "#f97316";
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAYS_LONG =
  "domingo segunda-feira terça-feira quarta-feira quinta-feira sexta-feira sábado".split(" ");

type Bar = {
  key: string;
  label: string;
  from: number;
  to: number;
  /** Número escrito junto da barra. */
  value: string;
  title: string;
  lines: string[];
  day?: string;
  empty?: boolean;
};

/** Barras que vão de um valor a outro (cascata) ou partem do zero (diferenças). Um só eixo, em kg. */
function RangeBars({
  bars,
  linked,
  zero,
  picked,
  onPick,
  label,
}: {
  bars: Bar[];
  /** Liga o fim de cada barra ao começo da seguinte. */
  linked?: boolean;
  zero?: boolean;
  picked: string | null;
  onPick: (key: string) => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  const [hover, setHover] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setW(el.clientWidth || 640);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = useChartHeight(290);
  const M = { l: 44, r: 16, t: 22, b: 28 };
  const real = bars.filter((b) => !b.empty);
  const all = real.flatMap((b) => [b.from, b.to]).concat(zero ? [0] : []);
  const min = Math.min(...all),
    max = Math.max(...all);
  const room = Math.max(0.4, (max - min) * 0.14);
  const lo = min - room,
    hi = max + room;
  const raw = (hi - lo) / 4;
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((s) => s >= raw) ?? 50;
  const grid: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) grid.push(Number(v.toFixed(2)));
  const Y = (v: number) => M.t + ((hi - v) / (hi - lo)) * (H - M.t - M.b);
  const slot = (W - M.l - M.r) / bars.length;
  const bw = Math.min(40, Math.max(3, slot * 0.62));
  const X = (i: number) => M.l + slot * (i + 0.5);
  const every = Math.max(1, Math.ceil(46 / slot));
  const active = bars.find((b) => b.key === (hover ?? picked));
  const ai = active ? bars.indexOf(active) : -1;

  return (
    <div ref={box} className="relative w-full" style={{ height: H }}>
      <svg width={W} height={H} role="group" aria-label={label} className="block">
        {grid.map((v) => (
          <g key={v} className="text-foreground">
            <line
              x1={M.l}
              x2={W - M.r}
              y1={Y(v)}
              y2={Y(v)}
              stroke="currentColor"
              strokeOpacity={zero && v === 0 ? 0.45 : 0.09}
            />
            <text
              x={M.l - 8}
              y={Y(v)}
              textAnchor="end"
              dominantBaseline="central"
              fontSize="12"
              fill="currentColor"
              fillOpacity="0.62"
            >
              {kgText(v, step < 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const down = b.to <= b.from;
          const top = Math.min(Y(b.from), Y(b.to));
          const h = Math.max(3, Math.abs(Y(b.from) - Y(b.to)));
          const on = active === b;
          return (
            <g
              key={b.key}
              role="button"
              tabIndex={b.empty ? -1 : 0}
              aria-label={`${b.title}: ${b.lines[0]}`}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHover(b.key)}
              onPointerLeave={() => setHover(null)}
              onClick={() => !b.empty && onPick(b.key)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                if (!b.empty) onPick(b.key);
              }}
              className="cursor-pointer text-foreground outline-none [&:focus-visible>rect:first-child]:fill-opacity-10"
            >
              <rect
                x={X(i) - slot / 2}
                y={0}
                width={slot}
                height={H - M.b}
                fill="currentColor"
                fillOpacity={on ? 0.06 : 0}
                rx="8"
              />
              {!b.empty && (
                <rect
                  className="nv-grow-y"
                  x={X(i) - bw / 2}
                  y={top}
                  width={bw}
                  height={h}
                  rx={Math.min(5, bw / 2, h / 2)}
                  fill={down ? DOWN : UP}
                  fillOpacity={active && !on ? 0.45 : 1}
                  style={{
                    transformOrigin: down ? "top" : "bottom",
                    animationDelay: `${Math.min(700, i * 35)}ms`,
                  }}
                />
              )}
              {linked && i < bars.length - 1 && (
                <line
                  x1={X(i) + bw / 2}
                  x2={X(i + 1) - bw / 2}
                  y1={Y(b.to)}
                  y2={Y(b.to)}
                  stroke="currentColor"
                  strokeOpacity="0.35"
                />
              )}
              {!b.empty && slot >= 40 && (
                <text
                  x={X(i)}
                  y={down ? top + h + 14 : top - 7}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill="currentColor"
                >
                  {b.value}
                </text>
              )}
              {(bars.length - 1 - i) % every === 0 && (
                <text
                  x={X(i)}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize="12"
                  fill="currentColor"
                  fillOpacity={on ? 1 : 0.62}
                >
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {active && !active.empty && (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-56 rounded-xl border border-border bg-popover/95 px-3 py-2 text-[13px] leading-snug text-popover-foreground shadow-xl"
          style={{
            top: 0,
            // Ao lado da barra, para não cobri-la.
            ...(X(ai) > W / 2 ? { right: W - X(ai) + bw / 2 + 10 } : { left: X(ai) + bw / 2 + 10 }),
          }}
        >
          <b>{active.title}</b>
          {active.lines.map((l) => (
            <p key={l} className="tabular-nums text-muted-foreground first-of-type:text-foreground">
              {l}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

type View = "medidas" | "mes" | "semana";
const VIEWS = [
  { value: "medidas", label: "Pesagens" },
  { value: "mes", label: "Por mês" },
  { value: "semana", label: "Dia da semana" },
] as const;
const PERIODS = [
  { value: 30, label: "30 dias" },
  { value: 90, label: "3 meses" },
  { value: 365, label: "1 ano" },
  { value: 0, label: "Tudo" },
] as const;

export function WeightVariation({
  points,
  onDay,
}: {
  points: Weighing[];
  onDay: (day: string) => void;
}) {
  const [view, setView] = useState<View>("medidas");
  const [period, setPeriod] = useState<30 | 90 | 365 | 0>(90);
  const [picked, setPicked] = useState<string | null>(null);

  const list = useMemo(() => {
    const since = period ? acreDateKey(new Date(Date.now() - period * 86_400_000)) : "";
    const inPeriod = points.filter((p) => p.day >= since);
    return inPeriod.length >= 2 ? inPeriod : points.slice(-2);
  }, [points, period]);
  const s = useMemo(
    () => weightVariation(list.map((p) => ({ date: p.day, kg: p.kg }))).summary,
    [list],
  );
  const weekly = view === "medidas" && list.length > 32;

  const bars: Bar[] = useMemo(() => {
    if (view === "mes")
      return monthlyChange(list).map((m) => ({
        key: m.month,
        label: monthShort(m.month),
        from: m.from,
        to: m.to,
        value: signed(m.delta),
        title: monthText(m.month),
        lines: [
          changeText(m.delta),
          `De ${kgText(m.from)} a ${kgText(m.to)} kg, ${m.count} ${m.count === 1 ? "pesagem" : "pesagens"}`,
        ],
        day: m.day,
      }));
    if (view === "semana") {
      const week = weekdayPattern(list);
      return [1, 2, 3, 4, 5, 6, 0].map((d) => {
        const w = week[d];
        return {
          key: String(d),
          label: WEEKDAYS[d],
          from: 0,
          to: w.diff ?? 0,
          value: signed(w.diff ?? 0),
          title: WEEKDAYS_LONG[d],
          lines: w.count
            ? [
                `${changeText(w.diff ?? 0)} que a sua média`,
                `${w.count} ${w.count === 1 ? "pesagem" : "pesagens"}`,
              ]
            : ["sem pesagens"],
          empty: !w.count,
        };
      });
    }
    const rows = weekly ? lastOfWeek(list) : list;
    return rows.slice(1).map((p, i) => ({
      key: p.day,
      label: dayText(p.day, false),
      from: rows[i].kg,
      to: p.kg,
      value: signed(p.kg - rows[i].kg),
      title: dayText(p.day),
      lines: [
        changeText(p.kg - rows[i].kg),
        `De ${kgText(rows[i].kg)} a ${kgText(p.kg)} kg, desde ${dayText(rows[i].day, false)}`,
      ],
      day: p.day,
    }));
  }, [view, list, weekly]);

  if (points.length < 2)
    return (
      <section
        className="rounded-2xl border border-border bg-card p-4 shadow-card"
        aria-label="Variação do peso"
      >
        <h3 className="text-lg font-bold">Variação do peso</h3>
        <p className="mt-4 grid min-h-52 place-items-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Registre pelo menos duas medidas para ver quanto o peso variou entre elas.
        </p>
      </section>
    );

  const selected = bars.find((b) => b.key === picked);
  const stats = [
    {
      label: "No período",
      value: `${signed(s.total ?? 0)} kg`,
      note: `${s.count} medidas em ${s.spanDays} ${s.spanDays === 1 ? "dia" : "dias"}`,
    },
    {
      label: "Ritmo médio",
      value: s.perWeek === null ? "Sem dados" : `${signed(s.perWeek, 2)} kg`,
      note: s.perWeek === null ? "precisa de 7 dias ou mais" : "por semana",
    },
    {
      label: "Maior queda",
      value: s.biggestDrop ? `${signed(s.biggestDrop.delta)} kg` : "Nenhuma",
      note: s.biggestDrop ? dayText(s.biggestDrop.date) : "neste período",
      day: s.biggestDrop?.date,
    },
    {
      label: "Maior alta",
      value: s.biggestRise ? `${signed(s.biggestRise.delta)} kg` : "Nenhuma",
      note: s.biggestRise ? dayText(s.biggestRise.date) : "neste período",
      day: s.biggestRise?.date,
    },
  ];
  const trend =
    s.streak && s.streak.count >= 2
      ? `${s.streak.count} medidas seguidas ${s.streak.direction === "down" ? "em queda" : "em alta"}.`
      : s.trend === "flat"
        ? "Peso estável no período."
        : "";
  const about = {
    medidas: `${weekly ? "Uma barra por semana, com a última pesagem dela" : "Cada barra vai do peso anterior ao novo"}. ${trend}`,
    mes: "Cada barra vai do último peso do mês anterior ao último peso do mês.",
    semana:
      "Quanto cada dia fica acima ou abaixo da sua média. É comum pesar mais na segunda, por sal e líquido do fim de semana.",
  }[view];

  return (
    <section
      className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-label="Variação do peso"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PillTabs
          label="Tipo de comparação"
          value={view}
          options={VIEWS}
          onChange={(v: View) => {
            setView(v);
            setPicked(null);
          }}
        />
        <PillTabs
          value={period}
          options={PERIODS}
          onChange={(v) => {
            setPeriod(v);
            setPicked(null);
          }}
        />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
        {stats.map((x) => (
          <div key={x.label} className="border-l-2 border-border pl-3">
            <dt className="text-[13px] text-muted-foreground">{x.label}</dt>
            <dd className="font-display text-xl font-bold tabular-nums">
              <CountText>{x.value}</CountText>
            </dd>
            <dd className="text-xs text-muted-foreground">{x.note}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <RangeBars
          key={`${view}${period}`}
          bars={bars}
          linked={view !== "semana"}
          zero={view === "semana"}
          picked={picked}
          onPick={(k) => setPicked((v) => (v === k ? null : k))}
          label={VIEWS.find((v) => v.value === view)!.label}
        />
      </div>
      <div className="mt-2 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
        <span className="inline-flex items-center gap-1.5">
          <i className="size-3 rounded-[3px]" style={{ background: DOWN }} />{" "}
          {view === "semana" ? "abaixo da média" : "perdeu"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-3 rounded-[3px]" style={{ background: UP }} />{" "}
          {view === "semana" ? "acima da média" : "ganhou"}
        </span>
        {selected?.day ? (
          <button
            type="button"
            onClick={() => onDay(selected.day!)}
            className="nv-swap-in ml-auto h-10 !rounded-xl bg-muted px-4 text-[13px] font-semibold hover:bg-muted/70"
          >
            Ver o dia {dayText(selected.day, false)}
          </button>
        ) : (
          <span className="min-w-0 flex-1 basis-64 text-muted-foreground">{about}</span>
        )}
      </div>
    </section>
  );
}
