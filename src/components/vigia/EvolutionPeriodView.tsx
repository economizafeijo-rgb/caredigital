import { ink } from "@/lib/ink";
import { useMemo, useState } from "react";
import {
  Wine,
  Activity,
  Coffee,
  Milk,
  Waves,
  CalendarCheck,
  ClipboardList,
  Droplets,
  Flame,
  Moon,
  Pill,
  Scale,
  Sparkles,
  Target,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  acreDayHour,
  GOAL_INFO,
  GOAL_METRICS,
  goalObservation,
  longDay,
  monthGrid,
  monthlySummaries,
  MONTH_NAMES,
  summarize,
  summaryTone,
  type DayMetrics,
  type GoalMetric,
  type Targets,
} from "@/lib/day-metrics";
import {
  ChartTip,
  hm,
  Kpi,
  METRIC_STYLE,
  nf,
  Panel,
  STATUS_STYLE,
  SUMMARY_HEX,
} from "./evolution-ui";

type Tab =
  | "metas"
  | "hidratacao"
  | "alimentacao"
  | "suplementos"
  | "medicacao"
  | "sono"
  | "miccao"
  | "cafeina"
  | "lactose"
  | "alcool"
  | "atividade"
  | "peso";
const TABS: { key: Tab; label: string }[] = [
  { key: "metas", label: "Metas" },
  { key: "hidratacao", label: "Hidratação" },
  { key: "alimentacao", label: "Alimentação" },
  { key: "suplementos", label: "Suplementos" },
  { key: "medicacao", label: "Medicação" },
  { key: "sono", label: "Sono" },
  { key: "miccao", label: "Micção" },
  { key: "cafeina", label: "Cafeína" },
  { key: "lactose", label: "Lactose" },
  { key: "alcool", label: "Álcool" },
  { key: "atividade", label: "Atividade" },
  { key: "peso", label: "Peso" },
];
const SHORT_MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const axis = { fontSize: 11, fill: "currentColor" } as const;

type Row = {
  day: string;
  label: string;
  full: string;
  value: number | null;
  value2?: number | null;
  target?: number | null;
  color: string;
};
type Series = {
  name: string;
  unit: string;
  digits: number;
  color: string;
  line?: boolean;
  secondary?: { name: string; unit: string; color: string };
};
const SERIES: Record<Tab, Series> = {
  metas: { name: "Metas atingidas", unit: "%", digits: 0, color: "#10b981" },
  hidratacao: { name: "Água", unit: "ml", digits: 0, color: "#0ea5e9" },
  alimentacao: {
    name: "Calorias",
    unit: "kcal",
    digits: 0,
    color: "#f97316",
    secondary: { name: "Proteínas", unit: "g", color: "#f43f5e" },
  },
  suplementos: { name: "Doses tomadas", unit: "doses", digits: 0, color: "#8b5cf6" },
  medicacao: { name: "Doses confirmadas", unit: "doses", digits: 0, color: "#ec4899" },
  sono: { name: "Horas de sono", unit: "h", digits: 1, color: "#6366f1" },
  miccao: { name: "Idas ao banheiro", unit: "idas", digits: 1, color: "#38bdf8" },
  cafeina: { name: "Cafeína", unit: "mg", digits: 0, color: "#d97706" },
  lactose: { name: "Lactose ingerida", unit: "g", digits: 1, color: "#ec4899" },
  alcool: { name: "Álcool puro", unit: "g", digits: 0, color: "#7c3aed" },
  atividade: { name: "Atividade física", unit: "min", digits: 0, color: "#10b981" },
  peso: { name: "Peso", unit: "kg", digits: 1, color: "#c026d3", line: true },
};
const TAB_METRIC: Partial<Record<Tab, GoalMetric>> = {
  hidratacao: "hidratacao",
  alimentacao: "calorias",
  suplementos: "suplementos",
  medicacao: "medicacao",
  sono: "sono",
};

function dayRows(days: DayMetrics[], tab: Tab, targets: Targets): Row[] {
  return days.map((d) => {
    const metric = TAB_METRIC[tab];
    const goal = metric ? d.goals.find((g) => g.metric === metric) : undefined;
    const color =
      tab === "metas"
        ? SUMMARY_HEX[d.summary]
        : goal && (goal.status === "atingida" || goal.status === "nao_atingida")
          ? STATUS_STYLE[goal.status].hex
          : SERIES[tab].color;
    const base = { day: d.day, label: d.day.slice(8), full: longDay(d.day), color };
    switch (tab) {
      case "metas":
        return { ...base, value: d.score, target: 100 };
      case "hidratacao":
        return {
          ...base,
          value: d.waterAllMl > 0 ? d.waterMl : null,
          target: goal?.target ?? null,
        };
      case "alimentacao":
        return {
          ...base,
          value: d.kcal > 0 ? d.kcal : null,
          value2: d.protein > 0 ? d.protein : null,
          target: targets.kcal,
        };
      case "suplementos":
        return {
          ...base,
          value: d.supplements.planned > 0 ? d.supplements.taken : null,
          target: d.supplements.planned || null,
        };
      case "medicacao":
        return {
          ...base,
          value: d.medication.planned > 0 ? d.medication.taken : null,
          target: d.medication.planned || null,
        };
      case "sono":
        return { ...base, value: d.sleep ? Number(d.sleep.hours.toFixed(2)) : null, target: 8 };
      case "miccao":
        return { ...base, value: d.extras?.urine || null, target: null };
      case "cafeina": {
        const mg = d.extras?.caffeineMg || null;
        return {
          ...base,
          value: mg,
          target: 400,
          color: mg && mg > 400 ? "var(--nv-red)" : base.color,
        };
      }
      case "lactose":
        return { ...base, value: d.extras?.lactoseG || null, target: 18 };
      case "alcool": {
        const g = d.extras?.alcoholG || null;
        // Limite de baixo risco da OMS/Ministério da Saúde: até 2 doses (20 g) por dia.
        return { ...base, value: g, target: 20, color: g && g > 20 ? "var(--nv-red)" : base.color };
      }
      case "atividade":
        return { ...base, value: d.activityMinutes || null, target: 30 };
      case "peso":
        return { ...base, value: d.weightKg, target: targets.targetWeightKg };
    }
  });
}

function monthRows(days: DayMetrics[], tab: Tab, targets: Targets, year: number): Row[] {
  return monthlySummaries(days).map(({ month, summary: s }) => {
    const base = {
      day: `${year}-${String(month).padStart(2, "0")}-01`,
      label: SHORT_MONTHS[month - 1],
      full: `${MONTH_NAMES[month - 1]} de ${year}`,
      color: SERIES[tab].color,
    };
    switch (tab) {
      case "metas":
        return {
          ...base,
          value: s.goalsEvaluated ? Math.round((s.goalsMet / s.goalsEvaluated) * 100) : null,
          target: 100,
        };
      case "hidratacao":
        return { ...base, value: s.avgWaterMl, target: targets.waterMl };
      case "alimentacao":
        return { ...base, value: s.avgKcal, value2: s.avgProtein, target: targets.kcal };
      case "suplementos":
        return { ...base, value: s.supplementAdherence, target: 100 };
      case "medicacao":
        return { ...base, value: s.medicationAdherence, target: 100 };
      case "sono":
        return { ...base, value: s.avgSleepHours, target: 8 };
      case "miccao":
        return { ...base, value: s.avgUrine, target: null };
      case "cafeina":
        return { ...base, value: s.avgCaffeineMg, target: 400 };
      case "lactose":
        return { ...base, value: s.avgLactoseG, target: 18 };
      case "alcool":
        return { ...base, value: s.avgAlcoholG, target: 20 };
      case "atividade":
        return { ...base, value: s.activityMinutes || null, target: null };
      case "peso":
        return { ...base, value: s.weightLast, target: targets.targetWeightKg };
    }
  });
}

type WeightRow = Row & { delta: number | null; good: boolean | null };

/** Peso no período: curva com área, barras da variação entre pesagens e resumo que reage ao toque. */
function WeightChart({
  rows,
  yearly,
  onPick,
}: {
  rows: Row[];
  yearly: boolean;
  onPick: (day: string) => void;
}) {
  const [bars, setBars] = useState(false);
  const [focus, setFocus] = useState<"min" | "max" | null>(null);
  const target = rows.find((r) => r.target)?.target ?? null;
  const data = useMemo<WeightRow[]>(() => {
    let prev: number | null = null;
    return rows.map((r) => {
      let delta: number | null = null;
      let good: boolean | null = null;
      if (r.value !== null) {
        if (prev !== null) {
          delta = Math.round((r.value - prev) * 10) / 10;
          good =
            delta === 0
              ? null
              : target
                ? Math.abs(r.value - target) < Math.abs(prev - target)
                : delta < 0;
        }
        prev = r.value;
      }
      return { ...r, delta, good };
    });
  }, [rows, target]);
  const vals = data.map((r) => r.value).filter((v): v is number => v !== null);
  if (!vals.length)
    return (
      <p className="grid h-56 place-items-center rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
        Sem registros de peso neste período.
      </p>
    );
  const first = vals[0];
  const last = vals[vals.length - 1];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const change = Math.round((last - first) * 10) / 10;
  const lo = Math.floor(Math.min(min, target ?? min) - 1);
  const hi = Math.ceil(Math.max(max, target ?? max) + 1);
  const maxDelta = Math.max(0.5, ...data.map((r) => Math.abs(r.delta ?? 0)));
  const col = { good: "#10b981", bad: "#f59e0b", flat: "#94a3b8", line: "#c026d3" };
  const pick = (key: "min" | "max") => setFocus((f) => (f === key ? null : key));
  const focusVal = focus === "min" ? min : focus === "max" ? max : null;
  return (
    <div>
      <div className="mb-2 grid grid-cols-2 gap-1 text-[11px] sm:grid-cols-4">
        <div className="border border-border px-2 py-1">
          <span className="block text-muted-foreground">Último peso</span>
          <b className="text-sm tabular-nums">{nf(last, 1)} kg</b>
        </div>
        <div className="border border-border px-2 py-1">
          <span className="block text-muted-foreground">{yearly ? "No ano" : "No período"}</span>
          <b
            className="text-sm tabular-nums"
            style={{ color: ink(change === 0 ? undefined : change < 0 ? col.good : col.bad) }}
          >
            {change > 0 ? "+" : ""}
            {nf(change, 1)} kg
          </b>
        </div>
        <button
          type="button"
          aria-pressed={focus === "min"}
          onClick={() => pick("min")}
          className={`border px-2 py-1 text-left ${focus === "min" ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"}`}
        >
          <span className="block text-muted-foreground">Menor</span>
          <b className="text-sm tabular-nums">{nf(min, 1)} kg</b>
        </button>
        <button
          type="button"
          aria-pressed={focus === "max"}
          onClick={() => pick("max")}
          className={`border px-2 py-1 text-left ${focus === "max" ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"}`}
        >
          <span className="block text-muted-foreground">Maior</span>
          <b className="text-sm tabular-nums">{nf(max, 1)} kg</b>
        </button>
      </div>
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <button
          type="button"
          aria-pressed={bars}
          onClick={() => setBars((v) => !v)}
          className={`h-6 border px-2 font-bold ${bars ? "border-primary bg-primary/10 text-foreground" : "border-border"}`}
        >
          Barras de variação
        </button>
        <span className="inline-flex items-center gap-1">
          <i className="size-2 rounded-full" style={{ background: col.good }} /> mais perto da meta
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="size-2 rounded-full" style={{ background: col.bad }} /> mais longe
        </span>
      </div>
      <div className="h-64 w-full cursor-pointer sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            onClick={(state: any) => {
              const day = state?.activePayload?.[0]?.payload?.day;
              if (day) onPick(day);
            }}
          >
            <defs>
              <linearGradient id="weight-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={col.line} stopOpacity={0.35} />
                <stop offset="100%" stopColor={col.line} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="2 6"
              stroke="currentColor"
              className="text-border/60"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={axis}
              className="text-muted-foreground"
              tickLine={false}
              axisLine={false}
              interval={yearly ? 0 : "preserveStartEnd"}
              minTickGap={8}
            />
            <YAxis
              yAxisId="left"
              tick={axis}
              className="text-muted-foreground"
              tickLine={false}
              axisLine={false}
              width={46}
              domain={[lo, hi]}
            />
            <YAxis yAxisId="delta" hide domain={[-maxDelta * 1.3, maxDelta * 4.5]} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }}
              content={
                <ChartTip
                  title={(r) => r.full}
                  rows={(r: WeightRow) => [
                    [
                      "Peso",
                      r.value === null ? "sem pesagem" : `${nf(r.value, 1)} kg`,
                      col.line,
                    ] as [string, string, string],
                    ...(r.delta !== null
                      ? [
                          [
                            "Desde a pesagem anterior",
                            `${r.delta > 0 ? "+" : ""}${nf(r.delta, 1)} kg`,
                            r.good === null ? col.flat : r.good ? col.good : col.bad,
                          ] as [string, string, string],
                        ]
                      : []),
                    ...(r.value !== null && target
                      ? [
                          [
                            r.value > target ? "Acima da meta" : "Abaixo da meta",
                            `${nf(Math.abs(r.value - target), 1)} kg`,
                            "#10b981",
                          ] as [string, string, string],
                        ]
                      : []),
                    ["Clique para abrir", yearly ? "o mês" : "o dia"],
                  ]}
                />
              }
            />
            {target && (
              <ReferenceLine
                yAxisId="left"
                y={target}
                stroke="#10b981"
                strokeDasharray="5 5"
                strokeOpacity={0.85}
                label={{
                  value: `meta ${nf(target, 1)} kg`,
                  position: "insideTopRight",
                  fill: "#10b981",
                  fontSize: 10,
                }}
              />
            )}
            {focusVal !== null && (
              <ReferenceLine
                yAxisId="left"
                y={focusVal}
                stroke={col.line}
                strokeDasharray="2 4"
                label={{
                  value: `${focus === "min" ? "menor" : "maior"} ${nf(focusVal, 1)} kg`,
                  position: "insideBottomLeft",
                  fill: col.line,
                  fontSize: 10,
                }}
              />
            )}
            {bars && (
              <Bar
                yAxisId="delta"
                dataKey="delta"
                radius={[3, 3, 0, 0]}
                maxBarSize={yearly ? 28 : 14}
              >
                {data.map((r) => (
                  <Cell
                    key={r.day}
                    fill={r.good === null ? col.flat : r.good ? col.good : col.bad}
                    fillOpacity={0.85}
                  />
                ))}
              </Bar>
            )}
            <Area
              yAxisId="left"
              dataKey="value"
              type="monotoneX"
              stroke={col.line}
              strokeWidth={3}
              fill="url(#weight-area)"
              dot={{ r: 3.5, fill: "#fff", stroke: col.line, strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              connectNulls
              isAnimationActive
              animationDuration={800}
              animationEasing="ease-out"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function PeriodChart({
  rows,
  tab,
  yearly,
  onPick,
}: {
  rows: Row[];
  tab: Tab;
  yearly: boolean;
  onPick: (day: string) => void;
}) {
  if (tab === "peso") return <WeightChart rows={rows} yearly={yearly} onPick={onPick} />;
  return <BarPeriodChart rows={rows} tab={tab} yearly={yearly} onPick={onPick} />;
}

const unitFor = (tab: Tab, yearly: boolean) => {
  if (!yearly) return SERIES[tab].unit;
  const map: Partial<Record<Tab, string>> = {
    suplementos: "%",
    medicacao: "%",
    hidratacao: "ml/dia",
    alimentacao: "kcal/dia",
    miccao: "idas/dia",
    cafeina: "mg/dia",
    atividade: "min no mês",
    lactose: "g/dia",
    alcool: "g/dia",
  };
  return map[tab] ?? SERIES[tab].unit;
};

/** Gráfico de barras do período: destaque ao passar o dedo, meta e média como linhas fixas e resumo no topo. */
function BarPeriodChart({
  rows,
  tab,
  yearly,
  onPick,
}: {
  rows: Row[];
  tab: Tab;
  yearly: boolean;
  onPick: (day: string) => void;
}) {
  const series = SERIES[tab];
  const unit = unitFor(tab, yearly);
  const [hover, setHover] = useState<number | null>(null);
  const [showSecond, setShowSecond] = useState(true);
  const withData = rows.filter((r) => r.value !== null);
  if (!withData.length)
    return (
      <p className="grid h-56 place-items-center rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
        Sem registros neste período para esta categoria.
      </p>
    );
  const vals = withData.map((r) => r.value as number);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const best = withData.reduce((a, r) => ((r.value as number) > (a.value as number) ? r : a));
  // Meta como linha reta: o valor mais frequente do período (evita a "escadinha" quando muda num dia).
  const targets = rows.map((r) => r.target).filter((t): t is number => !!t);
  const freq = new Map<number, number>();
  for (const t of targets) freq.set(t, (freq.get(t) ?? 0) + 1);
  const target = targets.length ? [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0] : null;
  const isLimit = tab === "cafeina";
  const inGoal = target
    ? withData.filter((r) =>
        isLimit ? (r.value as number) <= target : (r.value as number) >= target,
      ).length
    : null;
  const focus = hover !== null ? rows[hover] : (withData[withData.length - 1] ?? null);
  const fmt = (v: number | null | undefined, d = series.digits) =>
    v === null || v === undefined ? "—" : nf(v, d);
  const colors = Array.from(new Set(rows.map((r) => r.color)));
  const legend =
    tab === "metas"
      ? null
      : TAB_METRIC[tab] || isLimit
        ? [
            ["#10b981", isLimit ? "Dentro do limite" : "Meta atingida"],
            ["#ef4444", isLimit ? "Acima do limite" : "Meta não atingida"],
          ]
        : null;

  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-l-2 pl-3"
        style={{ borderColor: series.color }}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-muted-foreground">
            {focus ? focus.full : series.name}
            {hover === null && focus ? " · último registro" : ""}
          </p>
          <p className="flex items-baseline gap-1.5">
            <span
              className="font-display text-2xl font-extrabold tabular-nums"
              style={{ color: ink(focus?.value != null ? focus.color : undefined) }}
            >
              {fmt(focus?.value)}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">
              {focus?.value != null ? unit : "sem registro"}
            </span>
            {series.secondary && focus?.value2 != null && (
              <span
                className="ml-2 text-xs font-bold"
                style={{ color: ink(series.secondary.color) }}
              >
                {nf(focus.value2)} {series.secondary.unit} de {series.secondary.name.toLowerCase()}
              </span>
            )}
          </p>
        </div>
        <dl className="flex flex-wrap gap-1.5 text-[11px]">
          <div className="rounded-lg border border-border px-2 py-1">
            <dt className="text-muted-foreground">Média</dt>
            <dd className="font-bold tabular-nums">
              {fmt(avg)} {unit}
            </dd>
          </div>
          <button
            type="button"
            onClick={() => onPick(best.day)}
            className="rounded-lg border border-border px-2 py-1 text-left hover:bg-muted"
          >
            <span className="block text-muted-foreground">Maior · {best.label}</span>
            <span className="block font-bold tabular-nums">
              {fmt(best.value)} {unit}
            </span>
          </button>
          {target !== null && inGoal !== null && (
            <div className="rounded-lg border border-border px-2 py-1">
              <dt className="text-muted-foreground">{isLimit ? "Dentro do limite" : "Na meta"}</dt>
              <dd className="font-bold tabular-nums">
                {inGoal} de {withData.length}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className="h-64 w-full cursor-pointer sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={rows}
            margin={{
              top: 14,
              right: series.secondary && showSecond ? 4 : 10,
              left: -12,
              bottom: 0,
            }}
            onMouseMove={(state: any) =>
              setHover(
                typeof state?.activeTooltipIndex === "number" ? state.activeTooltipIndex : null,
              )
            }
            onMouseLeave={() => setHover(null)}
            onClick={(state: any) => {
              const day = state?.activePayload?.[0]?.payload?.day;
              if (day) onPick(day);
            }}
          >
            <defs>
              {colors.map((c) => (
                <linearGradient
                  key={c}
                  id={`pbar-${c.replace("#", "")}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={c} stopOpacity={1} />
                  <stop offset="100%" stopColor={c} stopOpacity={0.35} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              strokeDasharray="2 6"
              stroke="currentColor"
              className="text-border/50"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={axis}
              className="text-muted-foreground"
              tickLine={false}
              axisLine={false}
              interval={yearly ? 0 : "preserveStartEnd"}
              minTickGap={16}
            />
            <YAxis
              yAxisId="left"
              tick={axis}
              className="text-muted-foreground"
              tickLine={false}
              axisLine={false}
              width={46}
              domain={[0, (max: number) => Math.max(max, target ?? 0) * 1.08]}
              tickFormatter={(v: number) => nf(v)}
            />
            {series.secondary && showSecond && (
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ ...axis, fill: series.secondary.color }}
                tickLine={false}
                axisLine={false}
                width={36}
              />
            )}
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: "rgba(148,163,184,0.10)" }}
              content={() => null}
            />
            {target !== null && (
              <ReferenceLine
                yAxisId="left"
                y={target}
                stroke={isLimit ? "var(--nv-red)" : "#10b981"}
                strokeDasharray="6 4"
                strokeWidth={1.5}
                label={{
                  value: `${isLimit ? "limite" : "meta"} ${nf(target, series.digits)}`,
                  position: "insideTopRight",
                  fill: isLimit ? "var(--nv-red)" : "#10b981",
                  fontSize: 10,
                  fontWeight: 700,
                }}
              />
            )}
            {vals.length > 1 && (
              <ReferenceLine
                yAxisId="left"
                y={avg}
                stroke="#94a3b8"
                strokeDasharray="2 4"
                label={{
                  value: "média",
                  position: "insideBottomLeft",
                  fill: "#94a3b8",
                  fontSize: 10,
                }}
              />
            )}
            <Bar
              yAxisId="left"
              dataKey="value"
              radius={[6, 6, 2, 2]}
              maxBarSize={yearly ? 40 : 20}
              isAnimationActive
              animationDuration={500}
              animationEasing="ease-out"
            >
              {rows.map((row, i) => (
                <Cell
                  key={row.day}
                  fill={`url(#pbar-${row.color.replace("#", "")})`}
                  fillOpacity={hover === null || hover === i ? 1 : 0.35}
                  stroke={hover === i ? row.color : "none"}
                  strokeWidth={1.5}
                />
              ))}
            </Bar>
            {series.secondary && showSecond && (
              <Line
                yAxisId="right"
                dataKey="value2"
                type="linear"
                stroke={series.secondary.color}
                strokeWidth={2}
                strokeOpacity={0.9}
                dot={{ r: 3, fill: series.secondary.color, strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
        {legend ? (
          legend.map(([c, l]) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-sm" style={{ background: c }} /> {l}
            </span>
          ))
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm" style={{ background: series.color }} /> {series.name}
          </span>
        )}
        {series.secondary && (
          <button
            type="button"
            aria-pressed={showSecond}
            onClick={() => setShowSecond((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-semibold ${showSecond ? "border-border text-foreground" : "border-dashed border-border"}`}
          >
            <i className="h-0.5 w-3 rounded-full" style={{ background: series.secondary.color }} />
            {series.secondary.name}
          </button>
        )}
        <span className="ml-auto">Toque numa barra para abrir {yearly ? "o mês" : "o dia"}</span>
      </div>
    </div>
  );
}

function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Categoria do gráfico"
      className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
    >
      {TABS.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={tab === item.key}
          onClick={() => onChange(item.key)}
          className={`h-7 shrink-0 px-2.5 text-xs font-bold transition ${tab === item.key ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted text-muted-foreground hover:text-foreground"}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function Kpis({ days }: { days: DayMetrics[] }) {
  const s = summarize(days);
  const delta =
    s.weightFirst !== null && s.weightLast !== null && s.weightFirst !== s.weightLast
      ? s.weightLast - s.weightFirst
      : null;
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4 2xl:grid-cols-6">
      <Kpi
        icon={Target}
        label="Metas atingidas"
        tone="bg-emerald-500/15 text-emerald-600"
        value={s.goalsEvaluated ? `${Math.round((s.goalsMet / s.goalsEvaluated) * 100)}%` : "—"}
        note={`${s.goalsMet} de ${s.goalsEvaluated} metas avaliadas`}
      />
      <Kpi
        icon={CalendarCheck}
        label="Dias completos"
        tone="bg-sky-500/15 text-sky-600"
        value={`${s.daysAllMet}`}
        note={`de ${s.daysEvaluated} dias avaliados · ${s.daysWithData} com registros`}
      />
      <Kpi
        icon={Droplets}
        label="Água por dia"
        tone="bg-sky-500/15 text-sky-600"
        value={s.avgWaterMl ? `${nf(s.avgWaterMl)} ml` : "—"}
        note="média dos dias com registro"
      />
      <Kpi
        icon={Flame}
        label="Calorias por dia"
        tone="bg-orange-500/15 text-orange-600"
        value={s.avgKcal ? `${nf(s.avgKcal)} kcal` : "—"}
        note={
          s.avgProtein
            ? `${nf(s.avgProtein)} g de proteína em média`
            : "média dos dias com registro"
        }
      />
      <Kpi
        icon={Sparkles}
        label="Suplementos"
        tone="bg-violet-500/15 text-violet-600"
        value={s.supplementAdherence !== null ? `${s.supplementAdherence}%` : "—"}
        note="doses programadas tomadas"
      />
      <Kpi
        icon={Pill}
        label="Medicação"
        tone="bg-pink-500/15 text-pink-600"
        value={s.medicationAdherence !== null ? `${s.medicationAdherence}%` : "—"}
        note="doses programadas confirmadas"
      />
      <Kpi
        icon={Moon}
        label="Sono médio"
        tone="bg-indigo-500/15 text-indigo-600"
        value={s.avgSleepHours ? hm(s.avgSleepHours) : "—"}
        note="das noites registradas"
      />
      <Kpi
        icon={Scale}
        label="Peso no período"
        tone="bg-fuchsia-500/15 text-fuchsia-600"
        value={
          delta !== null
            ? `${delta > 0 ? "+" : ""}${nf(delta, 1)} kg`
            : s.weightLast !== null
              ? `${nf(s.weightLast, 1)} kg`
              : "—"
        }
        note={
          delta !== null
            ? `${nf(s.weightFirst, 1)} → ${nf(s.weightLast, 1)} kg`
            : s.weightLast !== null
              ? "único registro no período"
              : "sem pesagem no período"
        }
      />
      <Kpi
        icon={Waves}
        label="Micção por dia"
        tone="bg-sky-500/15 text-sky-600"
        value={s.avgUrine ? `${nf(s.avgUrine, 1)} idas` : "—"}
        note="média dos dias com registro"
      />
      <Kpi
        icon={Coffee}
        label="Cafeína por dia"
        tone="bg-amber-500/15 text-amber-600"
        value={s.avgCaffeineMg ? `${nf(s.avgCaffeineMg)} mg` : "—"}
        note="anotada + bebidas e refeições"
      />
      <Kpi
        icon={Milk}
        label="Lactose por dia"
        tone="bg-pink-500/15 text-pink-600"
        value={s.avgLactoseG ? `${nf(s.avgLactoseG)} g` : "—"}
        note={`bebidas e refeições com leite · ${s.lactoseTotal} ${s.lactoseTotal === 1 ? "sintoma" : "sintomas"}`}
      />
      <Kpi
        icon={Wine}
        label="Álcool por dia"
        tone="bg-violet-500/15 text-violet-600"
        value={s.avgAlcoholG ? `${nf(s.avgAlcoholG)} g` : "—"}
        note={
          s.alcoholDays
            ? `${s.alcoholDays} ${s.alcoholDays === 1 ? "dia" : "dias"} com bebida · ${s.alcoholDoses} ${s.alcoholDoses === 1 ? "dose" : "doses"}`
            : "nenhuma bebida alcoólica registrada"
        }
      />
      <Kpi
        icon={Activity}
        label="Atividade física"
        tone="bg-emerald-500/15 text-emerald-600"
        value={s.activityMinutes ? `${nf(s.activityMinutes)} min` : "—"}
        note={`${s.activityDays} ${s.activityDays === 1 ? "dia ativo" : "dias ativos"}`}
      />
    </div>
  );
}

function MetricStats({ days }: { days: DayMetrics[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {GOAL_METRICS.map((metric) => {
        const goals = days
          .flatMap((d) => d.goals)
          .filter(
            (g) => g.metric === metric && (g.status === "atingida" || g.status === "nao_atingida"),
          );
        const met = goals.filter((g) => g.status === "atingida").length;
        const pct = goals.length ? Math.round((met / goals.length) * 100) : 0;
        const style = METRIC_STYLE[metric];
        const Icon = style.icon;
        return (
          <div key={metric} className="border border-border bg-muted/40 px-2.5 py-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <Icon size={14} className={style.text} />
                {GOAL_INFO[metric].label}
              </span>
              <span className="tabular-nums">{goals.length ? `${met}/${goals.length}` : "—"}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden bg-muted">
              <i
                className="block h-full transition-all duration-700"
                style={{ width: `${pct}%`, background: style.hex }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EvolutionMonthView({
  year,
  month,
  days,
  targets,
  onOpenDay,
}: {
  year: number;
  month: number;
  days: DayMetrics[];
  targets: Targets;
  onOpenDay: (day: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("metas");
  const byDay = new Map(days.map((d) => [d.day, d]));
  const todayKey = acreDayHour(Date.now()).day;
  const misses = days
    .flatMap((d) =>
      d.goals
        .filter((g) => g.status === "nao_atingida")
        .map((goal) => ({
          day: d.day,
          goal,
          saved: d.reviews.some((r) => r.metric === goal.metric),
        })),
    )
    .reverse();
  return (
    <div className="grid gap-3">
      <Kpis days={days} />
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Panel
          title="Calendário do mês"
          note="Cada dia mostra o resultado das metas. Toque para abrir as 24 horas."
        >
          <div className="grid grid-cols-7 gap-1 text-center">
            {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
              <span key={i} className="pb-1 text-[11px] font-bold text-muted-foreground">
                {d}
              </span>
            ))}
            {monthGrid(year, month)
              .flat()
              .map((day, i) => {
                if (!day) return <span key={i} />;
                const m = byDay.get(day);
                const tone = summaryTone[m?.summary ?? "empty"];
                const evaluated =
                  m?.goals.filter((g) => g.status === "atingida" || g.status === "nao_atingida") ??
                  [];
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={m?.future}
                    onClick={() => onOpenDay(day)}
                    title={`${longDay(day)} · ${tone.label}${evaluated.length ? ` · ${evaluated.filter((g) => g.status === "atingida").length}/${evaluated.length} metas` : ""}`}
                    aria-label={`${longDay(day)}: ${tone.label}`}
                    className={`flex min-h-[2.7rem] flex-col items-center justify-between p-1 text-xs font-bold ring-1 transition hover:brightness-125 disabled:cursor-default disabled:hover:translate-y-0 ${tone.cell} ${day === todayKey ? "outline outline-2 outline-offset-1 outline-primary" : ""}`}
                  >
                    <span className="tabular-nums">{Number(day.slice(8))}</span>
                    <span className="flex min-h-2 flex-wrap justify-center gap-0.5">
                      {m?.goals
                        .filter((g) => g.status !== "sem_registro" && g.status !== "sem_meta")
                        .map((g) => (
                          <i
                            key={g.metric}
                            className="size-1.5 rounded-full"
                            style={{ background: STATUS_STYLE[g.status].hex }}
                          />
                        ))}
                    </span>
                  </button>
                );
              })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {(["ok", "partial", "miss", "open", "empty"] as const).map((key) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <i className={`size-2.5 rounded-full ${summaryTone[key].dot}`} />
                {summaryTone[key].label}
              </span>
            ))}
          </div>
        </Panel>
        <Panel
          title="Evolução no mês"
          note="Passe o mouse ou toque nas barras; clique para abrir o dia."
        >
          <TabBar tab={tab} onChange={setTab} />
          <div className="mt-2">
            <PeriodChart
              rows={dayRows(days, tab, targets)}
              tab={tab}
              yearly={false}
              onPick={onOpenDay}
            />
          </div>
        </Panel>
      </div>
      <Panel title="Metas por categoria" note="Quantas vezes cada meta foi atingida neste mês">
        <MetricStats days={days} />
      </Panel>
      <details className="group border border-border border-t-2 border-t-primary/50 bg-card p-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold [&::-webkit-details-marker]:hidden">
          <ClipboardList size={14} className="text-amber-500" />
          Observações do mês
          <span className="bg-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
            {misses.length}
          </span>
          <span className="ml-auto text-[11px] font-medium text-muted-foreground group-open:hidden">
            Mostrar
          </span>
          <span className="ml-auto hidden text-[11px] font-medium text-muted-foreground group-open:inline">
            Ocultar
          </span>
        </summary>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Registradas pelo sistema quando uma meta não foi atingida
        </p>
        <div className="mt-2">
          {misses.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              Nenhuma meta deixou de ser atingida neste mês.
            </p>
          ) : (
            <ul className="grid max-h-60 gap-1 overflow-y-auto pr-1">
              {Object.entries(
                misses.slice(0, 60).reduce<Record<string, typeof misses>>((acc, m) => {
                  (acc[m.day] ??= []).push(m);
                  return acc;
                }, {}),
              ).map(([day, list]) => (
                <li key={day}>
                  <div className="grid gap-0.5 border-l-2 border-l-amber-500/60 bg-muted/30 px-2.5 py-1.5 text-xs transition hover:bg-muted/60">
                    <button
                      type="button"
                      onClick={() => onOpenDay(day)}
                      className="group flex w-full items-center gap-2 text-left"
                    >
                      <ClipboardList size={15} className="shrink-0 text-amber-500" />
                      <strong className="text-[13px] first-letter:uppercase">{longDay(day)}</strong>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        {list.length}{" "}
                        {list.length === 1 ? "meta não atingida" : "metas não atingidas"}
                      </span>
                      <span className="ml-auto text-[11px] font-semibold text-muted-foreground transition-colors group-hover:text-foreground">
                        Abrir o dia
                      </span>
                    </button>
                    <ul className="grid gap-0.5 pl-5 text-[11px] text-muted-foreground">
                      {list.map(({ goal, saved }) => (
                        <li key={goal.metric} className="leading-snug">
                          <span className="text-foreground">{goalObservation(goal, day)}</span>
                          {!saved && (
                            <span className="text-[11px]"> · será registrada no histórico</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}

export function EvolutionYearView({
  year,
  days,
  targets,
  onOpenMonth,
}: {
  year: number;
  days: DayMetrics[];
  targets: Targets;
  onOpenMonth: (month: number) => void;
}) {
  const [tab, setTab] = useState<Tab>("metas");
  const months = monthlySummaries(days);
  return (
    <div className="grid gap-3">
      <Kpis days={days} />
      <Panel
        title={`Evolução em ${year}`}
        note="Média por mês. Clique em uma barra para abrir o mês."
      >
        <TabBar tab={tab} onChange={setTab} />
        <div className="mt-2">
          <PeriodChart
            rows={monthRows(days, tab, targets, year)}
            tab={tab}
            yearly
            onPick={(day) => onOpenMonth(Number(day.slice(5, 7)))}
          />
        </div>
      </Panel>
      <Panel title="Meses do ano" note="Cada quadrado é um dia, colorido pelo resultado das metas">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {months.map(({ month, summary: s, days: list }) => (
            <button
              key={month}
              type="button"
              onClick={() => onOpenMonth(month)}
              className="rounded-2xl border border-border bg-surface/60 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-card"
            >
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-bold capitalize">{MONTH_NAMES[month - 1]}</p>
                <p className="text-xs font-extrabold tabular-nums">
                  {s.goalsEvaluated ? `${Math.round((s.goalsMet / s.goalsEvaluated) * 100)}%` : "—"}
                </p>
              </div>
              <div className="mt-2 flex flex-wrap gap-[3px]" aria-hidden="true">
                {list.map((d) => (
                  <i
                    key={d.day}
                    className="size-2.5 rounded-[3px]"
                    style={{ background: SUMMARY_HEX[d.summary] }}
                  />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                {s.daysWithData} dia(s) com registros · {s.daysAllMet} completo(s)
              </p>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
