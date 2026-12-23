import { CountText } from "./CountText";
import { revealElement } from "./WindowDeck";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Coffee,
  Cookie,
  Moon,
  MoonStar,
  UtensilsCrossed,
  ChevronDown,
  X,
  Flame,
  LineChart as LineIcon,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { EvoChart } from "./EvoChart";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { dayTempStats, feel, useHourlyTemps } from "@/lib/weather";
import { goalTargets, parseFoodText, sumNutrients } from "@/lib/food-parser";
import type { ClientSection } from "@/lib/client-pages";
import { HydrationDaysChart } from "./HydrationDaysChart";
import { drinkKind, drinkTags } from "@/lib/drink-kind";
import { DayDetailDialog } from "./DayDetailDialog";

type Row = { day: string; a: number; b: number; t?: number };
type Config = {
  title: string;
  subtitle: string;
  unit: string;
  a: { label: string; color: string; to: string };
  b?: { label: string; color: string; to: string };
  goalLabel?: string;
};
export type InsightSection =
  "agenda" | "hidratacao" | "medicacao" | "alimentacao" | "atividade" | "suplementos" | "historico";

const configs: Record<InsightSection, Config> = {
  agenda: {
    title: "Registros concluídos por dia",
    subtitle:
      "Remédios, água, refeições, movimento e sono feitos · toque em um dia para ver os detalhes",
    unit: "",
    a: { label: "Concluídos", color: "#7c3aed", to: "#d946ef" },
    b: { label: "Pendentes", color: "#f59e0b", to: "#fbbf24" },
  },
  hidratacao: {
    title: "Líquidos por dia",
    subtitle: "Água e outras bebidas comparadas à sua meta",
    unit: "ml",
    a: { label: "Total de líquidos", color: "#0284c7", to: "#22d3ee" },
    b: { label: "Outras bebidas", color: "#8b5cf6", to: "#a78bfa" },
    goalLabel: "Meta",
  },
  medicacao: {
    title: "Adesão às doses por dia",
    subtitle: "Doses confirmadas e doses sem registro",
    unit: "",
    a: { label: "Confirmadas", color: "#e11d48", to: "#fb7185" },
    b: { label: "Sem registro", color: "#94a3b8", to: "#cbd5e1" },
  },
  alimentacao: {
    goalLabel: "Meta",
    title: "Calorias registradas por dia",
    subtitle: "Estimativa a partir das refeições descritas",
    unit: "kcal",
    a: { label: "Calorias", color: "#059669", to: "#84cc16" },
    b: { label: "Proteína (g)", color: "#e11d48", to: "#fb7185" },
  },
  atividade: {
    title: "Minutos de atividade por dia",
    subtitle: "Referência da OMS: 150 minutos por semana",
    unit: "min",
    a: { label: "Minutos", color: "#ea580c", to: "#fbbf24" },
    b: { label: "Distância (km)", color: "#0ea5e9", to: "#38bdf8" },
  },
  suplementos: {
    title: "Doses de suplementos por dia",
    subtitle: "Constância da sua suplementação",
    unit: "",
    a: { label: "Doses tomadas", color: "#7c3aed", to: "#f59e0b" },
  },
  historico: {
    title: "Registros por dia",
    subtitle: "Tudo o que você registrou na plataforma",
    unit: "",
    a: { label: "Cuidados e refeições", color: "#475569", to: "#94a3b8" },
    b: { label: "Água (registros)", color: "#0284c7", to: "#22d3ee" },
  },
};
export const insightSections = Object.keys(configs) as InsightSection[];
export const isInsightSection = (section: ClientSection): section is InsightSection =>
  (insightSections as string[]).includes(section);

const dayOf = (iso: string) => acreDateKey(new Date(iso));

type DrinkLine = { at: string; name: string; ml: number; unit?: string };
const clock = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
const short = (key: string) => key.slice(8, 10) + "/" + key.slice(5, 7);
const weekday = (key: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" })
    .format(new Date(key + "T12:00:00Z"))
    .replace(".", "");
const fmt = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Preenche os dias sem registro com zero, do mais antigo ao mais recente. */
export function fillDays(
  map: Map<string, { a: number; b: number }>,
  days: number,
  today = acreDateKey(),
): Row[] {
  const end = Date.parse(today + "T12:00:00Z");
  return Array.from({ length: days }, (_, index) => {
    const key = new Date(end - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10);
    const value = map.get(key);
    return { day: key, a: value?.a ?? 0, b: value?.b ?? 0 };
  });
}

/** Média móvel de 3 dias da série principal: a linha de tendência desenhada sobre as barras. */
export function withTrend(rows: Row[]): Row[] {
  return rows.map((row, index) => {
    const slice = rows.slice(Math.max(0, index - 2), index + 1);
    return {
      ...row,
      t: Number((slice.reduce((sum, item) => sum + item.a, 0) / slice.length).toFixed(1)),
    };
  });
}

/** Maior sequência atual de dias seguidos com registro, contando a partir de hoje. */
export function currentStreak(rows: Row[]): number {
  let streak = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].a > 0) streak++;
    else if (i === rows.length - 1)
      continue; // hoje ainda pode estar em andamento
    else break;
  }
  return streak;
}

async function load(
  section: InsightSection,
  patientId: string,
  ownerId: string,
): Promise<{
  map: Map<string, { a: number; b: number }>;
  goal: number | null;
  drinks: Map<string, DrinkLine[]>;
  parts: Map<string, Map<string, number>>;
}> {
  const db = supabase as any;
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const sinceDay = since.slice(0, 10);
  const map = new Map<string, { a: number; b: number }>();
  const add = (day: string, a: number, b = 0) => {
    const cur = map.get(day) ?? { a: 0, b: 0 };
    map.set(day, { a: cur.a + a, b: cur.b + b });
  };
  let goal: number | null = null;
  const drinks = new Map<string, DrinkLine[]>();
  // Agenda: quantos registros de cada tipo houve em cada dia.
  const parts = new Map<string, Map<string, number>>();
  const part = (day: string, label: string, n = 1) => {
    const m = parts.get(day) ?? new Map<string, number>();
    m.set(label, (m.get(label) ?? 0) + n);
    parts.set(day, m);
  };
  if (section === "agenda") {
    // Mesmas fontes do "Meu dia": tudo o que foi feito conta como concluído; cuidados da equipe sem confirmação ficam pendentes.
    const own = (table: string, col: string, extra?: (q: any) => any) => {
      let q = db.from(table).select(col).eq("patient_id", patientId);
      if (extra) q = extra(q);
      return q.limit(3000).then(
        (r: any) => r.data ?? [],
        () => [],
      );
    };
    const [team, meds, sups, water, bevs, log, meals, sleep] = await Promise.all([
      db
        .from("care_daily_checklist")
        .select("scheduled_at,completed_at")
        .eq("patient_id", patientId)
        .gte("scheduled_at", since)
        .lte("scheduled_at", new Date().toISOString())
        .limit(3000)
        .then(
          (r: any) => r.data ?? [],
          () => [],
        ),
      own("care_client_medication_intakes", "taken_on", (q) => q.gte("taken_on", sinceDay)),
      own("care_supplement_intakes", "taken_on", (q) => q.gte("taken_on", sinceDay)),
      own("care_hydration", "recorded_at", (q) => q.gte("recorded_at", since)),
      own("care_client_beverages", "consumed_at", (q) => q.gte("consumed_at", since)),
      own("care_activity_log", "happened_at,category", (q) =>
        q
          .in("category", ["refeicao", "atividade"])
          .in("event_type", ["confirmed", "logged"])
          .gte("happened_at", since),
      ),
      own("care_nutrition_meal_logs", "recorded_at", (q) => q.gte("recorded_at", since)),
      own("care_sleep_logs", "bed_at", (q) => q.gte("bed_at", since)),
    ]);
    for (const t of team) {
      const d = dayOf(t.scheduled_at);
      add(d, t.completed_at ? 1 : 0, t.completed_at ? 0 : 1);
      part(d, t.completed_at ? "Cuidados da equipe" : "Pendentes");
    }
    for (const r of meds) (add(r.taken_on, 1), part(r.taken_on, "Remédios"));
    for (const r of sups) (add(r.taken_on, 1), part(r.taken_on, "Suplementos"));
    for (const r of water) (add(dayOf(r.recorded_at), 1), part(dayOf(r.recorded_at), "Água"));
    for (const r of bevs)
      (add(dayOf(r.consumed_at), 1), part(dayOf(r.consumed_at), "Outras bebidas"));
    for (const r of log) {
      const d = dayOf(r.happened_at);
      add(d, 1);
      part(d, r.category === "atividade" ? "Movimento" : "Refeições");
    }
    for (const r of meals) (add(dayOf(r.recorded_at), 1), part(dayOf(r.recorded_at), "Refeições"));
    for (const r of sleep) (add(dayOf(r.bed_at), 1), part(dayOf(r.bed_at), "Sono"));
  } else if (section === "medicacao") {
    let query = db
      .from("care_daily_checklist")
      .select("category,scheduled_at,completed_at")
      .eq("patient_id", patientId)
      .gte("scheduled_at", since)
      .lte("scheduled_at", new Date().toISOString())
      .limit(3000);
    if (section === "medicacao") query = query.eq("category", "medicacao");
    const rows = await query;
    for (const t of rows.data ?? [])
      add(dayOf(t.scheduled_at), t.completed_at ? 1 : 0, t.completed_at ? 0 : 1);
    if (section === "medicacao") {
      const own = await db
        .from("care_client_medication_intakes")
        .select("taken_on")
        .eq("patient_id", patientId)
        .gte("taken_on", sinceDay)
        .limit(2000);
      for (const t of own.data ?? []) add(t.taken_on, 1, 0);
    }
  } else if (section === "hidratacao") {
    const [water, profile, drinksRes] = await Promise.all([
      db
        .from("care_hydration")
        .select("amount_ml,recorded_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("recorded_at", since)
        .limit(3000),
      db
        .from("care_hydration_profiles")
        .select("target_ml")
        .eq("patient_id", patientId)
        .maybeSingle(),
      db
        .from("care_client_beverages")
        .select("name,kind,amount_ml,consumed_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("consumed_at", since)
        .limit(3000),
    ]);
    for (const w of water.data ?? []) {
      const day = dayOf(w.recorded_at);
      add(day, Number(w.amount_ml));
      const list = drinks.get(day) ?? [];
      list.push({ at: w.recorded_at, name: "Água", ml: Number(w.amount_ml) || 0 });
      drinks.set(day, list);
    }
    for (const d of drinksRes?.data ?? []) {
      const day = dayOf(d.consumed_at);
      add(day, Number(d.amount_ml), Number(d.amount_ml));
      const list = drinks.get(day) ?? [];
      list.push({
        at: d.consumed_at,
        name: String(d.name || d.kind || "Bebida"),
        ml: Number(d.amount_ml) || 0,
      });
      drinks.set(day, list);
    }
    goal = Number(profile.data?.target_ml) || null;
  } else if (section === "alimentacao") {
    const rows = await db
      .from("care_activity_log")
      .select("happened_at,details")
      .eq("patient_id", patientId)
      .eq("category", "refeicao")
      .in("event_type", ["confirmed", "logged"])
      .gte("happened_at", since)
      .limit(2000);
    for (const r of rows.data ?? []) {
      const total = sumNutrients(
        parseFoodText(String(r.details?.description || r.details?.title || "")).map(
          (food) => food.nutrients,
        ),
      );
      add(dayOf(r.happened_at), Math.round(total.kcal), Math.round(total.protein));
      const day = dayOf(r.happened_at);
      const list = drinks.get(day) ?? [];
      list.push({
        at: r.happened_at,
        name: String(r.details?.description || r.details?.title || "Refeição"),
        ml: Math.round(total.kcal),
        unit: "kcal",
      });
      drinks.set(day, list);
    }
    // Linha de referência: meta de calorias do perfil (ou estimada pelo objetivo e peso).
    const pref = await db
      .from("care_nutrition_preferences")
      .select("objective,weight_kg,target_kcal")
      .eq("patient_id", patientId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    const p = pref.data;
    goal =
      Number(p?.target_kcal) ||
      (p ? goalTargets(p.objective, Number(p.weight_kg) || null).kcal : null);
  } else if (section === "atividade") {
    const rows = await db
      .from("care_activity_log")
      .select("happened_at,details")
      .eq("patient_id", patientId)
      .eq("category", "atividade")
      .gte("happened_at", since)
      .limit(2000);
    for (const r of rows.data ?? [])
      add(
        dayOf(r.happened_at),
        Number(r.details?.duration_minutes) || 0,
        Number(r.details?.distance_km) || 0,
      );
    goal = 22; // ~150 min por semana
  } else if (section === "suplementos") {
    const rows = await db
      .from("care_supplement_intakes")
      .select("taken_on")
      .eq("patient_id", patientId)
      .gte("taken_on", sinceDay)
      .limit(2000);
    for (const r of rows.data ?? []) add(r.taken_on, 1);
  } else {
    const [log, water] = await Promise.all([
      db
        .from("care_activity_log")
        .select("happened_at")
        .eq("patient_id", patientId)
        .gte("happened_at", since)
        .limit(3000),
      db
        .from("care_hydration")
        .select("recorded_at")
        .eq("patient_id", patientId)
        .gte("recorded_at", since)
        .limit(3000),
    ]);
    for (const r of log.data ?? []) add(dayOf(r.happened_at), 1, 0);
    for (const r of water.data ?? []) add(dayOf(r.recorded_at), 0, 1);
  }
  return { map, goal, drinks, parts };
}

const ranges = [
  [7, "7 dias"],
  [14, "14 dias"],
  [30, "30 dias"],
] as const;
const DAY = 86_400_000;
const toX = (key: string) => Date.parse(key + "T12:00:00Z");
const fromX = (x: number) => new Date(x).toISOString().slice(0, 10);
const compact = (v: number) =>
  v >= 10000
    ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
    : fmt(v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
/** Séries com a mesma unidade da principal podem dividir o eixo; as demais aparecem só na dica. */
const sharesAxis = (s: InsightSection) =>
  s === "agenda" || s === "medicacao" || s === "historico" || s === "hidratacao";

export function SectionInsights({
  section,
  patientId,
  ownerId,
  revision = 0,
}: {
  section: InsightSection;
  patientId: string;
  ownerId: string;
  revision?: number;
}) {
  const config = configs[section];
  const [data, setData] = useState<{
    map: Map<string, { a: number; b: number }>;
    goal: number | null;
    drinks: Map<string, DrinkLine[]>;
    parts: Map<string, Map<string, number>>;
  } | null>(null);
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [hidden, setHidden] = useState<{ a: boolean; b: boolean; t: boolean }>({
    a: false,
    b: false,
    // Média móvel desligada por padrão: era a linha laranja curva que confundia a leitura.
    t: true,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [empty_, setEmptyNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!empty_) return;
    const t = window.setTimeout(() => setEmptyNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [empty_]);
  const [open, setOpen] = useState(true);
  const [detailDay, setDetailDay] = useState<string | null>(null);
  const wx = useHourlyTemps(31, { patientId, ownerId });

  const [intakeTick, setIntakeTick] = useState(0);
  useEffect(() => {
    const bump = () => setIntakeTick((n) => n + 1);
    window.addEventListener("nv-intake-changed", bump);
    return () => window.removeEventListener("nv-intake-changed", bump);
  }, []);
  useEffect(() => {
    let active = true;
    void load(section, patientId, ownerId).then(
      (result) => {
        if (active) setData(result);
      },
      () => {
        if (active) setData({ map: new Map(), goal: null, drinks: new Map(), parts: new Map() });
      },
    );
    return () => {
      active = false;
    };
  }, [section, patientId, ownerId, revision, intakeTick]);
  useEffect(() => {
    setSelected(null);
    setHidden({ a: false, b: false, t: false });
  }, [section]);

  const rows = useMemo(() => withTrend(fillDays(data?.map ?? new Map(), days)), [data, days]);
  const rowsWithItems = useMemo(
    () => rows.map((r) => ({ ...r, items: data?.drinks.get(r.day) ?? [] })),
    [rows, data],
  );
  const TREND = {
    label: "Tendência (3 dias)",
    color: section === "medicacao" ? "#4f46e5" : "#f59e0b",
  };
  const previous = useMemo(
    () => fillDays(data?.map ?? new Map(), days * 2).slice(0, days),
    [data, days],
  );
  const total = rows.reduce((sum, row) => sum + row.a, 0);
  const previousTotal = previous.reduce((sum, row) => sum + row.a, 0);
  const activeDays = rows.filter((row) => row.a > 0).length;
  const average = activeDays ? total / activeDays : 0;
  const best = rows.reduce((top, row) => (row.a > top.a ? row : top), rows[0]);
  const streak = currentStreak(rows);
  const change =
    previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : null;
  const picked = rows.find((row) => row.day === selected) ?? rows[rows.length - 1];
  const empty = total === 0 && rows.every((row) => row.b === 0);
  const unit = config.unit ? " " + config.unit : "";
  const hasRecords = (day: string) => {
    const r = rows.find((row) => row.day === day);
    return !!r && (r.a > 0 || r.b > 0);
  };
  const noRecords = (day: string) => setEmptyNotice(`${day.slice(8, 10)}/${day.slice(5, 7)}`);
  const goalDays =
    data?.goal && section !== "alimentacao"
      ? rows.filter((row) => row.a >= data.goal!).length
      : null;
  const byX = useMemo(() => new Map(rows.map((r) => [toX(r.day), r])), [rows]);
  const bOnAxis = Boolean(config.b) && sharesAxis(section);

  const isWater = section === "hidratacao";
  // Calorias: a cor de cada barra diz como o dia ficou em relação à meta (±10%).
  const byGoal = section === "alimentacao" && Boolean(data?.goal);
  const goalColor = (v: number) =>
    v > data!.goal! * 1.1 ? "#f59e0b" : v < data!.goal! * 0.9 ? "#38bdf8" : "#10b981";
  const bars = hidden.a
    ? []
    : rows.map((r) => ({
        x: toX(r.day),
        w: DAY,
        parts:
          isWater && config.b
            ? [
                { y: Math.max(0, r.a - r.b), color: config.a.color, label: "Água" },
                ...(!hidden.b ? [{ y: r.b, color: config.b.color, label: config.b.label }] : []),
              ]
            : [
                { y: r.a, color: byGoal ? goalColor(r.a) : config.a.color, label: config.a.label },
                // Pendentes empilhados sobre os feitos: a barra inteira é o total programado do dia.
                ...(config.b && bOnAxis && !hidden.b
                  ? [{ y: r.b, color: config.b.color, label: config.b.label }]
                  : []),
              ],
      }));
  const series = [
    ...(!hidden.t
      ? [
          {
            id: "t",
            label: TREND.label,
            color: TREND.color,
            dots: days <= 14,
            live: true,
            points: rows.map((r) => ({ x: toX(r.day), y: r.t ?? 0 })),
          },
        ]
      : []),
  ];
  const tickEvery = days === 7 ? 1 : days === 14 ? 2 : 5;
  const xTicks = rows
    .filter((_, i) => (rows.length - 1 - i) % tickEvery === 0)
    .map((r) => ({ x: toX(r.day), label: short(r.day) }));
  const pct = data?.goal ? Math.round((picked.a / data.goal) * 100) : null;

  const stats = [
    {
      label: `Total · ${days} dias`,
      value: `${compact(total)}${unit}`,
      icon: change !== null && change < 0 ? TrendingDown : TrendingUp,
      note:
        change === null
          ? "sem período anterior"
          : `${change > 0 ? "+" : ""}${change}% vs. anterior`,
      tone:
        change === null
          ? ""
          : change >= 0
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-rose-600 dark:text-rose-400",
    },
    {
      label: "Média por dia ativo",
      value: `${compact(average)}${unit}`,
      icon: LineIcon,
      note: `${activeDays} de ${days} dias`,
      tone: "",
    },
    {
      label: "Melhor dia",
      value: best && best.a > 0 ? `${compact(best.a)}${unit}` : "—",
      icon: Trophy,
      note: best && best.a > 0 ? `${weekday(best.day)}, ${short(best.day)}` : "sem registros",
      tone: "",
    },
    {
      label: goalDays !== null ? "Dias na meta" : "Sequência",
      value: goalDays !== null ? `${goalDays}/${days}` : `${streak} dia${streak === 1 ? "" : "s"}`,
      icon: Flame,
      note:
        goalDays !== null
          ? `sequência de ${streak} dia${streak === 1 ? "" : "s"}`
          : streak > 1
            ? "continue assim"
            : "registre hoje",
      tone: "",
    },
  ];

  return (
    <section
      className="mb-3 overflow-hidden border border-border bg-card"
      aria-label={config.title}
      style={{ ["--ins" as string]: config.a.color }}
    >
      <div
        aria-hidden
        className="h-0.5 w-full"
        style={{ background: `linear-gradient(90deg, ${config.a.color}, ${config.a.to})` }}
      />
      <header className="flex flex-wrap items-center gap-2.5 px-3 py-2 sm:px-4">
        <span
          className="grid size-8 shrink-0 place-items-center text-white"
          style={{ background: `linear-gradient(135deg, ${config.a.color}, ${config.a.to})` }}
        >
          <LineIcon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-tight">{config.title}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {data && empty
              ? `Sem registros nos últimos ${days} dias — o gráfico aparece assim que você registrar.`
              : config.subtitle}
          </p>
        </div>
        <div role="group" aria-label="Período" className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          {ranges.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={days === value}
              onClick={() => {
                setDays(value);
                setSelected(null);
              }}
              className={`h-7 rounded-md px-2.5 text-xs font-semibold transition ${days === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? "Recolher gráfico" : "Mostrar gráfico"}
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <ChevronDown size={17} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </header>

      {open && !(data && empty) && (
        <div className="px-3 pb-3 sm:px-4">
          <dl className="grid grid-cols-2 overflow-hidden border border-border sm:grid-cols-4">
            {stats.map(({ label, value, icon: Icon, note, tone }, i) => (
              <div
                key={label}
                className={`min-w-0 px-3 py-1.5 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""} border-border`}
              >
                <dt className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-muted-foreground">
                  <Icon size={13} style={{ color: config.a.color }} />
                  {label}
                </dt>
                <dd className="truncate text-base font-extrabold tabular-nums leading-tight">
                  <CountText>{String(value)}</CountText>
                </dd>
                <dd className={`truncate text-[11px] text-muted-foreground ${tone}`}>{note}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 grid gap-3">
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["a", isWater ? "Água" : config.a.label, config.a.color, false],
                    ...(config.b && bOnAxis ? [["b", config.b.label, config.b.color, false]] : []),
                    ["t", TREND.label, TREND.color, false],
                  ] as [keyof typeof hidden, string, string, boolean][]
                ).map(([key, label, color, dashed]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={!hidden[key]}
                    onClick={() => setHidden((v) => ({ ...v, [key]: !v[key] }))}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition ${hidden[key] ? "text-muted-foreground line-through opacity-60 hover:opacity-100" : "bg-muted text-foreground hover:bg-muted/70"}`}
                  >
                    <i
                      className={`inline-block ${key === "a" || key === "b" ? "size-2.5 rounded-[3px]" : dashed ? "w-3.5 border-t-2 border-dashed" : "h-[3px] w-3.5 rounded-full"}`}
                      style={dashed ? { borderColor: color } : { background: color }}
                    />
                    {label}
                  </button>
                ))}
                {byGoal &&
                  [
                    ["#38bdf8", "Abaixo"],
                    ["#10b981", "Na meta (±10%)"],
                    ["#f59e0b", "Acima"],
                  ].map(([c, l]) => (
                    <span key={l} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <i className="size-2.5 rounded-[3px]" style={{ background: c }} />
                      {l}
                    </span>
                  ))}
                <span className="ml-auto text-[11px] text-muted-foreground">
                  {config.b && bOnAxis && !isWater
                    ? `Cada barra é um dia: ${config.a.label.toLowerCase()} embaixo, ${config.b.label.toLowerCase()} em cima. Toque para ver o dia.`
                    : "Cada barra é um dia. Toque para ver os detalhes."}
                </span>
              </div>
              {!data ? (
                <div className="h-[170px] animate-pulse bg-muted/60" />
              ) : empty ? (
                <div className="grid h-[230px] place-items-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
                  Ainda não há registros neste período.
                  <br />
                  Assim que você registrar, a linha de evolução aparece aqui.
                </div>
              ) : isWater ? (
                <HydrationDaysChart
                  rows={rowsWithItems}
                  goal={data.goal}
                  showWater={!hidden.a}
                  showDrinks={!hidden.b}
                  showTrend={!hidden.t}
                  selected={selected}
                  onPick={(day) => {
                    if (!hasRecords(day)) return noRecords(day);
                    setSelected(day);
                    setModal(true);
                    window.dispatchEvent(new CustomEvent("nv-hydration-day", { detail: day }));
                  }}
                />
              ) : (
                <EvoChart
                  height={170}
                  ariaLabel={`${config.title} nos últimos ${days} dias`}
                  xMin={toX(rows[0].day) - DAY * 0.6}
                  xMax={toX(rows[rows.length - 1].day) + DAY * 0.6}
                  xTicks={xTicks}
                  formatX={(x) => `${weekday(fromX(x))}, ${short(fromX(x))}`}
                  formatY={(v) => compact(v)}
                  goal={
                    data.goal && !hidden.a
                      ? {
                          y: data.goal,
                          label: `${config.goalLabel ?? "Referência"} ${compact(data.goal)}${unit}`,
                          color: "#10b981",
                        }
                      : undefined
                  }
                  bars={bars}
                  series={series}
                  selectedX={selected ? toX(selected) : null}
                  onPick={(x) => {
                    if (!hasRecords(fromX(x))) return noRecords(fromX(x));
                    setSelected(fromX(x));
                    setModal(true);
                  }}
                  detailAction={(x) => ({
                    label: "Ver registros do dia",
                    onClick: () => setDetailDay(fromX(x)),
                  })}
                  tip={(x) => {
                    const r = byX.get(x);
                    if (!r) return null;
                    return (
                      <>
                        {config.b && !bOnAxis && (
                          <p className="mt-1 flex justify-between gap-3">
                            <span className="text-muted-foreground">{config.b.label}</span>
                            <strong className="tabular-nums">{fmt(r.b)}</strong>
                          </p>
                        )}
                        {data.goal ? (
                          <p
                            className={`mt-1.5 border-t border-border pt-1.5 font-semibold ${r.a >= data.goal ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
                          >
                            {Math.round((r.a / data.goal) * 100)}% da meta
                          </p>
                        ) : null}
                      </>
                    );
                  }}
                />
              )}
            </div>

            {selected &&
              modal &&
              typeof document !== "undefined" &&
              createPortal(
                <div
                  className="fixed inset-0 z-[11600] grid !max-h-none place-items-end bg-slate-950/60 sm:place-items-center sm:p-4"
                  onClick={(e) => e.target === e.currentTarget && setModal(false)}
                >
                  <aside
                    role="dialog"
                    aria-modal="true"
                    aria-label="Detalhes do dia"
                    className="nv-sheet-up relative flex !max-h-[85vh] w-full flex-col overflow-y-auto overscroll-contain rounded-t-3xl border border-border bg-card p-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 shadow-2xl sm:!max-w-[420px] sm:rounded-2xl sm:pt-4"
                    style={{ borderTop: `3px solid ${config.a.color}` }}
                    aria-live="polite"
                  >
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setModal(false)}
                      aria-label="Fechar"
                      style={{ cursor: "pointer" }}
                      className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-muted hover:bg-muted/70"
                    >
                      <X size={16} />
                    </button>
                    <span
                      aria-hidden="true"
                      className="mx-auto mb-2 block h-1 w-10 rounded-full bg-muted-foreground/30 sm:hidden"
                    />
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                      <CalendarDays size={13} style={{ color: config.a.color }} />
                      {selected ? "Dia selecionado" : "Hoje"}
                    </p>
                    <p className="text-sm font-bold capitalize">
                      {weekday(picked.day)}, {short(picked.day)}
                    </p>
                    <p
                      className="mt-2 text-3xl font-extrabold tabular-nums leading-none"
                      style={{ color: config.a.color }}
                    >
                      {compact(picked.a)}
                      <span className="ml-1 text-sm font-semibold text-muted-foreground">
                        {config.unit}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {config.a.label}
                      {config.b && section === "agenda"
                        ? ""
                        : config.b
                          ? ` · ${fmt(picked.b)} ${section === "alimentacao" ? "g de proteína" : config.b.label.toLowerCase()}`
                          : ""}
                    </p>
                    {(section === "hidratacao" || section === "agenda") &&
                      (() => {
                        const t = dayTempStats(wx.temps, picked.day);
                        if (!t) return null;
                        const f = feel(t.max);
                        return (
                          <p
                            className="mt-2.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] leading-snug text-foreground/85"
                            style={{ background: `${f.color}12`, borderColor: `${f.color}40` }}
                          >
                            <b>Clima do dia:</b> {Math.round(t.min)}–{Math.round(t.max)} °C (média{" "}
                            {Math.round(t.avg)} °C, {f.label.toLowerCase()})
                            {section === "hidratacao" && average > 0
                              ? t.max >= 30 && picked.a >= average
                                ? ". Dia quente e você bebeu acima da média."
                                : t.max >= 30
                                  ? ". Dia quente e você bebeu abaixo da média: vale compensar nos próximos."
                                  : ""
                              : ""}
                          </p>
                        );
                      })()}
                    {pct !== null && (
                      <div className="mt-2.5">
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <i
                            className="block h-full rounded-full transition-[width] duration-700"
                            style={{
                              width: Math.min(100, pct) + "%",
                              background: `linear-gradient(90deg, ${config.a.color}, ${config.a.to})`,
                            }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {pct}% de {compact(data!.goal!)}
                          {unit}
                        </p>
                      </div>
                    )}
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {average > 0 && section === "agenda"
                        ? `${picked.a >= average ? "Acima" : "Abaixo"} da sua média de ${compact(average)} por dia (últimos ${days} dias).`
                        : average > 0
                          ? picked.a >= average
                            ? `Acima da sua média (${compact(average)}).`
                            : `Abaixo da sua média (${compact(average)}).`
                          : "Sem média ainda."}
                    </p>
                    {section === "agenda" && (
                      <div className="mt-3 min-h-0 flex-1">
                        {(() => {
                          const list = [...(data?.parts.get(picked.day) ?? new Map()).entries()]
                            .filter(([k]) => k !== "Pendentes")
                            .sort((x, y) => y[1] - x[1]);
                          const top = Math.max(1, ...list.map(([, n]) => n));
                          const done = picked.a;
                          const planned = picked.a + picked.b;
                          const rate = planned ? Math.round((done / planned) * 100) : null;
                          return (
                            <>
                              <div className="flex items-center gap-3 rounded-2xl border border-border p-3">
                                <span
                                  className="relative grid size-14 shrink-0 place-items-center rounded-full"
                                  style={{
                                    background: `conic-gradient(${config.a.color} ${(rate ?? 100) * 3.6}deg, color-mix(in srgb, currentColor 12%, transparent) 0)`,
                                  }}
                                >
                                  <span className="grid size-11 place-items-center rounded-full bg-card text-[13px] font-extrabold tabular-nums">
                                    {rate ?? 100}%
                                  </span>
                                </span>
                                <span className="grid gap-0.5 text-[12.5px]">
                                  <b>
                                    {done} {done === 1 ? "feito" : "feitos"}
                                    {picked.b > 0 && (
                                      <span className="text-amber-500">
                                        {" "}
                                        · {picked.b} {picked.b === 1 ? "pendente" : "pendentes"}
                                      </span>
                                    )}
                                  </b>
                                  <span className="text-muted-foreground">
                                    {picked.b > 0
                                      ? "do que estava programado para o dia"
                                      : "tudo o que estava programado foi feito"}
                                  </span>
                                </span>
                              </div>
                              <p className="mb-1.5 mt-3 text-[12px] font-semibold">
                                O que você registrou
                              </p>
                              {list.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-border p-3 text-center text-[12px] text-muted-foreground">
                                  Nada foi registrado neste dia.
                                </p>
                              ) : (
                                <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border">
                                  {list.map(([label, n], i) => {
                                    const c = AGENDA_TINT[label] ?? MIX[i % MIX.length];
                                    return (
                                      <li
                                        key={label}
                                        className="flex items-center gap-2.5 px-3 py-2 text-[12.5px]"
                                      >
                                        <i
                                          className="size-2.5 shrink-0 rounded-full"
                                          style={{ background: c }}
                                        />
                                        <span className="min-w-0 flex-1 truncate font-semibold">
                                          {label}
                                        </span>
                                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                          <b
                                            className="block h-full rounded-full"
                                            style={{ width: `${(n / top) * 100}%`, background: c }}
                                          />
                                        </span>
                                        <b className="w-6 shrink-0 text-right tabular-nums">{n}</b>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    )}
                    {config.b && section !== "agenda" && (
                      <DayComposition
                        lines={data?.drinks.get(picked.day) ?? []}
                        food={section === "alimentacao"}
                        color={config.a.color}
                      />
                    )}
                    <div className="mt-auto flex gap-1.5 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          const day = picked.day;
                          setModal(false);
                          // Hidratação: o dia já aparece na área de detalhes da própria página; leva até lá.
                          const area = isWater ? document.getElementById("nv-day-detail") : null;
                          if (area) {
                            window.dispatchEvent(
                              new CustomEvent("nv-hydration-day", { detail: day }),
                            );
                            window.setTimeout(() => revealElement(area, "start"), 60);
                          } else {
                            window.setTimeout(() => setDetailDay(day), 60);
                          }
                        }}
                        className="h-11 flex-1 rounded-xl text-sm font-bold text-white shadow-sm transition hover:brightness-110 active:scale-[.98]"
                        style={{
                          background: `linear-gradient(135deg, ${config.a.color}, ${config.a.to})`,
                        }}
                      >
                        Ver detalhes
                      </button>
                    </div>
                  </aside>
                </div>,
                document.body,
              )}
          </div>
        </div>
      )}
      {empty_ &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="status"
            className="fixed inset-x-0 top-4 z-[11700] mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-sm shadow-2xl"
          >
            <CalendarDays size={16} style={{ color: config.a.color }} />
            <span>
              <strong>Sem registros em {empty_}.</strong>{" "}
              <span className="text-muted-foreground">Nada foi registrado nesse dia.</span>
            </span>
          </div>,
          document.body,
        )}
      <DayDetailDialog
        patientId={patientId}
        ownerId={ownerId}
        focus={section === "agenda" || section === "historico" ? undefined : section}
        day={detailDay}
        waterTarget={data?.goal && section === "hidratacao" ? data.goal : null}
        onClose={() => setDetailDay(null)}
      />
    </section>
  );
}

/** Composição do dia: do que foi feito o total (água x outras bebidas, ou refeições), agrupado
 *  por nome, com barra empilhada; a lista completa por horário fica num bloco que abre e fecha. */
const AGENDA_TINT: Record<string, string> = {
  Água: "#38bdf8",
  "Outras bebidas": "#a78bfa",
  Refeições: "#34d399",
  Medicação: "#fb7185",
  Sono: "#818cf8",
  Micção: "#60a5fa",
  Atividade: "#fb923c",
  Suplementos: "#c084fc",
};
const MIX = ["#38bdf8", "#a78bfa", "#f59e0b", "#34d399", "#f472b6", "#fb923c", "#94a3b8"];
const MEAL_SLOTS = [
  { id: "cafe", label: "Café da manhã", from: 0, to: 10, color: "#f5c451", icon: Coffee },
  { id: "almoco", label: "Almoço", from: 10, to: 14.5, color: "#34d399", icon: UtensilsCrossed },
  { id: "lanche", label: "Lanche", from: 14.5, to: 18, color: "#f472b6", icon: Cookie },
  { id: "jantar", label: "Jantar", from: 18, to: 22, color: "#818cf8", icon: Moon },
  { id: "ceia", label: "Ceia", from: 22, to: 24, color: "#94a3b8", icon: MoonStar },
] as const;
const hourAcre = (iso: string) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(iso))
    .split(":")
    .map(Number);
  return h + m / 60;
};
const clockAcre = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

type CompRow = {
  id: string;
  title: string;
  sub: string;
  ml: number;
  n: number;
  color: string;
  icon: typeof Coffee;
  tags: { label: string; tone: "good" | "warn" | "info" }[];
};

/** Composição do dia. Bebidas: agrupadas pelo tipo (ícone e cor do tipo). Refeições: agrupadas
 *  pelo momento do dia (café, almoço, lanche, jantar). Passar o mouse ou tocar numa cor da barra
 *  destaca a linha correspondente e mostra o que ela representa, e vice-versa. */
function DayComposition({
  lines,
  food,
  color,
}: {
  lines: { at: string; name: string; ml: number; unit?: string }[];
  food: boolean;
  color: string;
}) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  if (!lines.length)
    return (
      <p className="mt-3 rounded-xl border border-dashed border-border p-3 text-center text-[12px] text-muted-foreground">
        {food ? "Nenhuma refeição registrada neste dia." : "Nenhuma bebida registrada neste dia."}
      </p>
    );
  const unit = lines[0].unit ?? "ml";
  const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
  const rows: CompRow[] = [];
  if (food) {
    for (const slot of MEAL_SLOTS) {
      const items = lines.filter((l) => {
        const h = hourAcre(l.at);
        return h >= slot.from && h < slot.to;
      });
      if (!items.length) continue;
      rows.push({
        id: slot.id,
        title: slot.label,
        sub: items
          .map((l) => `${clockAcre(l.at)} ${l.name.split(",")[0].replace(/^1 porção de /i, "")}`)
          .join(" · "),
        ml: items.reduce((a, l) => a + l.ml, 0),
        n: items.length,
        color: slot.color,
        icon: slot.icon,
        tags: [],
      });
    }
  } else {
    const byName = new Map<string, { ml: number; n: number }>();
    for (const l of lines) {
      const k = l.name.trim() || "Outro";
      const g = byName.get(k) ?? { ml: 0, n: 0 };
      g.ml += l.ml;
      g.n += 1;
      byName.set(k, g);
    }
    for (const [name, g] of byName) {
      const k = drinkKind(name);
      rows.push({
        id: name,
        title: name,
        sub: `${k.label} · ${g.n} ${g.n === 1 ? "vez" : "vezes"}`,
        ml: g.ml,
        n: g.n,
        color: k.color,
        icon: k.icon,
        tags: drinkTags(name),
      });
    }
    rows.sort((x, y) => {
      const wx = drinkKind(x.title).id === "agua" ? 1 : 0;
      const wy = drinkKind(y.title).id === "agua" ? 1 : 0;
      return wy - wx || y.ml - x.ml;
    });
  }
  const total = rows.reduce((a, r) => a + r.ml, 0) || 1;
  // Barra: refeições por momento; bebidas somadas por tipo (cada tipo uma cor).
  const segs = food
    ? rows.map((r) => ({
        id: r.id,
        label: r.title,
        color: r.color,
        icon: r.icon,
        ml: r.ml,
        rows: [r.id],
      }))
    : [
        ...rows
          .reduce((m, r) => {
            const k = drinkKind(r.title);
            const cur = m.get(k.id) ?? {
              id: k.id,
              label: k.label,
              color: k.color,
              icon: k.icon,
              ml: 0,
              rows: [] as string[],
            };
            cur.ml += r.ml;
            cur.rows.push(r.id);
            m.set(k.id, cur);
            return m;
          }, new Map<string, { id: string; label: string; color: string; icon: typeof Coffee; ml: number; rows: string[] }>())
          .values(),
      ];
  const hot = segs.find((g) => g.id === hover || g.rows.includes(hover ?? ""));
  const isHot = (rowId: string) => !hover || hot?.rows.includes(rowId);
  let acc = 0;
  const sorted = lines.slice().sort((x, y) => x.at.localeCompare(y.at));
  return (
    <div className="mt-3 grid gap-2.5" onMouseLeave={() => setHover(null)}>
      <div>
        <p className="mb-1.5 text-[12px] font-semibold">
          {food ? "Por refeição do dia" : "Por tipo de bebida"}
        </p>
        <div className="relative pt-7">
          {hot && (
            <span
              className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-popover px-2 py-1 text-[11px] font-semibold shadow-pop"
              style={{
                left: `clamp(3.5rem, ${(() => {
                  let x = 0;
                  for (const g of segs) {
                    if (g === hot) return x + (g.ml / total) * 50;
                    x += (g.ml / total) * 100;
                  }
                  return 50;
                })()}%, calc(100% - 3.5rem))`,
              }}
            >
              <i
                className="mr-1 inline-block size-2 rounded-full align-middle"
                style={{ background: hot.color }}
              />
              {hot.label} · {n0(hot.ml)} {unit} · {Math.round((hot.ml / total) * 100)}%
            </span>
          )}
          <div className="flex h-3.5 overflow-hidden rounded-full bg-muted">
            {segs.map((g) => {
              const w = (g.ml / total) * 100;
              acc += w;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-label={`${g.label}: ${n0(g.ml)} ${unit}, ${Math.round(w)}%`}
                  onMouseEnter={() => setHover(g.id)}
                  onFocus={() => setHover(g.id)}
                  onClick={() => setHover(hover === g.id ? null : g.id)}
                  className="h-full border-r-2 border-card transition-opacity last:border-r-0 focus-visible:outline-none"
                  style={{
                    width: `${w}%`,
                    background: g.color,
                    opacity: !hover || hot === g ? 1 : 0.3,
                  }}
                />
              );
            })}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {segs.map((g) => {
            const GI = g.icon;
            return (
              <button
                key={g.id}
                type="button"
                onMouseEnter={() => setHover(g.id)}
                onClick={() => setHover(hover === g.id ? null : g.id)}
                className="inline-flex items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2 text-[11.5px] font-semibold transition"
                style={{
                  background: `color-mix(in srgb, ${g.color} ${hot === g ? 28 : 14}%, transparent)`,
                  opacity: !hover || hot === g ? 1 : 0.5,
                }}
              >
                <span
                  className="grid size-5 place-items-center rounded-full"
                  style={{ background: g.color, color: "#0b0e14" }}
                >
                  <GI size={12} strokeWidth={2.4} />
                </span>
                {g.label}
                <span className="tabular-nums text-muted-foreground">
                  {Math.round((g.ml / total) * 100)}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border">
        {rows.map((r) => {
          const RI = r.icon;
          return (
            <li
              key={r.id}
              onMouseEnter={() => setHover(r.id)}
              className="flex items-center gap-3 px-3 py-2.5 text-[12.5px] transition-opacity"
              style={{ opacity: isHot(r.id) ? 1 : 0.4 }}
            >
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl"
                style={{
                  background: `color-mix(in srgb, ${r.color} 18%, transparent)`,
                  color: r.color,
                }}
              >
                <RI size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold" title={r.title}>
                  {r.title}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                  <span className="line-clamp-1" title={r.sub}>
                    {r.sub}
                  </span>
                  {r.tags.map((t) => (
                    <span
                      key={t.label}
                      className={`rounded-full px-1.5 py-px text-[10.5px] font-bold ${t.tone === "good" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : t.tone === "warn" ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground"}`}
                    >
                      {t.label}
                    </span>
                  ))}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <b className="block tabular-nums">
                  {n0(r.ml)}{" "}
                  <span className="text-[11px] font-medium text-muted-foreground">{unit}</span>
                </b>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {Math.round((r.ml / total) * 100)}%
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="overflow-hidden rounded-xl border border-border">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-[12.5px] font-semibold transition hover:bg-muted/50"
        >
          Todos os registros por horário ({lines.length})
          <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        <div
          className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        >
          <ol className="overflow-hidden">
            {sorted.map((l, i) => {
              const k = food ? null : drinkKind(l.name);
              const KI = k?.icon;
              return (
                <li
                  key={i}
                  className="flex items-center gap-2.5 border-t border-border/60 px-3 py-1.5 text-[12px]"
                >
                  <time className="w-11 shrink-0 font-semibold tabular-nums" style={{ color }}>
                    {clockAcre(l.at)}
                  </time>
                  {KI && <KI size={14} className="shrink-0" style={{ color: k!.color }} />}
                  <span className="min-w-0 flex-1 truncate" title={l.name}>
                    {l.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {n0(l.ml)} {l.unit ?? "ml"}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
