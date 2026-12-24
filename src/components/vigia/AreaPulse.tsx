import { useEffect, useMemo, useRef, useState } from "react";
import { ChartColumn, ChartSpline } from "lucide-react";
import { acreAddDays, acreDateKey } from "@/lib/acre-time";
import { CARE_CHANGED_EVENT } from "@/lib/care-sync";
import { runs, smoothPath } from "@/lib/chart";
import type { ClientSection } from "@/lib/client-pages";
import { buildDays, goalsMetPct, type DayMetrics } from "@/lib/day-metrics";
import { loadPeriodRaw, resolveTargets } from "@/lib/period-data";
import { LiveScene, type SceneKind } from "./LiveScene";

const DAYS = 14;
const WEEK_MOVE_GOAL = 150;

type Metric = {
  label: string;
  unit: string;
  color: string;
  scene: SceneKind;
  digits?: number;
  get: (d: DayMetrics) => number | null;
  goal?: (d: DayMetrics) => number | null;
  items?: (d: DayMetrics) => { label: string; value: number; color: string }[];
};
type Key =
  | "metas"
  | "agua"
  | "sono"
  | "atividade"
  | "distancia"
  | "medicacao"
  | "suplementos"
  | "calorias"
  | "proteina"
  | "carbo"
  | "gordura"
  | "peso"
  | "miccao"
  | "cafeina"
  | "lactose"
  | "alcool";

const some = (v: number | null | undefined) => (v && v > 0 ? v : null);
const target = (d: DayMetrics, metric: string) =>
  some(d.goals.find((g) => g.metric === metric)?.target);
const GOAL_COLORS = ["#3fe0c8", "#38bdf8", "#fbbf24", "#a5b4fc", "#fb7185", "#c084fc", "#fb923c"];
const doses = (taken: number, planned: number, color: string) => [
  { label: "tomada", value: taken, color },
  { label: "pendente", value: Math.max(0, planned - taken), color },
];
/** Uma esfera a cada 10 g de cada macronutriente. */
const macros = (d: DayMetrics) => [
  { label: "Proteína", value: d.protein / 10, color: "#fb7185" },
  { label: "Carboidrato", value: d.carbs / 10, color: "#fbbf24" },
  { label: "Gordura", value: d.fat / 10, color: "#a5b4fc" },
];

const METRICS: Record<Key, Metric> = {
  metas: {
    label: "Metas do dia",
    unit: "%",
    color: "#3fe0c8",
    scene: "rings",
    get: goalsMetPct,
    goal: () => 100,
    items: (d) =>
      d.goals
        .filter((g) => g.target > 0)
        .map((g, i) => ({
          label: g.label,
          value: g.pct,
          color: GOAL_COLORS[i % GOAL_COLORS.length],
        })),
  },
  agua: {
    label: "Água",
    unit: "ml",
    color: "#38bdf8",
    scene: "liquid",
    get: (d) => some(d.waterMl),
    goal: (d) => target(d, "hidratacao"),
  },
  sono: {
    label: "Sono",
    unit: "h",
    color: "#a5b4fc",
    scene: "sky",
    digits: 1,
    get: (d) => some(d.sleep?.hours),
    goal: () => 8,
  },
  atividade: {
    label: "Movimento",
    unit: "min",
    color: "#fb923c",
    scene: "run",
    get: (d) => some(d.activityMinutes),
    goal: () => Math.round(WEEK_MOVE_GOAL / 7),
  },
  distancia: {
    label: "Distância",
    unit: "km",
    color: "#fb923c",
    scene: "run",
    digits: 1,
    get: (d) => some(d.activityKm),
  },
  medicacao: {
    label: "Doses tomadas",
    unit: "",
    color: "#fb7185",
    scene: "pills",
    get: (d) => some(d.medication.taken),
    goal: (d) => some(d.medication.planned),
    items: (d) => doses(d.medication.taken, d.medication.planned, "#fb7185"),
  },
  suplementos: {
    label: "Suplementos tomados",
    unit: "",
    color: "#c084fc",
    scene: "pills",
    get: (d) => some(d.supplements.taken),
    goal: (d) => some(d.supplements.planned),
    items: (d) => doses(d.supplements.taken, d.supplements.planned, "#c084fc"),
  },
  calorias: {
    label: "Calorias",
    unit: "kcal",
    color: "#fbbf24",
    scene: "food",
    get: (d) => some(d.kcal),
    goal: (d) => target(d, "calorias"),
    items: macros,
  },
  proteina: {
    label: "Proteína",
    unit: "g",
    color: "#fb7185",
    scene: "food",
    get: (d) => some(d.protein),
    goal: (d) => target(d, "proteina"),
    items: (d) => macros(d).slice(0, 1),
  },
  carbo: {
    label: "Carboidrato",
    unit: "g",
    color: "#fbbf24",
    scene: "food",
    get: (d) => some(d.carbs),
    items: (d) => macros(d).slice(1, 2),
  },
  gordura: {
    label: "Gordura",
    unit: "g",
    color: "#a5b4fc",
    scene: "food",
    get: (d) => some(d.fat),
    items: (d) => macros(d).slice(2),
  },
  peso: {
    label: "Peso",
    unit: "kg",
    color: "#e879f9",
    scene: "scale",
    digits: 1,
    get: (d) => some(d.weightKg),
  },
  miccao: {
    label: "Idas ao banheiro",
    unit: "",
    color: "#facc15",
    scene: "liquid",
    get: (d) => some(d.extras?.urine),
  },
  cafeina: {
    label: "Cafeína",
    unit: "mg",
    color: "#d6a06a",
    scene: "liquid",
    get: (d) => some(d.extras?.caffeineMg),
  },
  lactose: {
    label: "Lactose",
    unit: "g",
    color: "#e2e8f0",
    scene: "liquid",
    digits: 1,
    get: (d) => some(d.extras?.lactoseG),
  },
  alcool: {
    label: "Álcool",
    unit: "g",
    color: "#f472b6",
    scene: "liquid",
    digits: 1,
    get: (d) => some(d.extras?.alcoholG),
  },
};

const AREA: Record<ClientSection, Key[]> = {
  hoje: ["metas", "agua", "sono", "atividade"],
  agenda: ["metas", "medicacao", "suplementos", "agua"],
  historico: ["agua", "calorias", "sono", "atividade"],
  medicacao: ["medicacao", "metas"],
  suplementos: ["suplementos", "metas"],
  hidratacao: ["agua", "miccao", "cafeina"],
  alimentacao: ["calorias", "proteina", "carbo", "gordura"],
  cardapios: ["calorias", "proteina", "carbo", "gordura"],
  guia: ["calorias", "proteina", "carbo", "gordura"],
  atividade: ["atividade", "distancia", "peso"],
  batimentos: ["atividade", "sono"],
  peso: ["peso", "calorias", "atividade"],
  medidas: ["peso", "atividade"],
  sono: ["sono", "cafeina", "atividade"],
  integrado: ["agua", "miccao", "cafeina", "lactose", "sono"],
  miccao: ["miccao", "agua"],
  cafeina: ["cafeina", "sono"],
  lactose: ["lactose", "agua"],
  alcool: ["alcool", "agua", "sono"],
  sintomas: ["sono", "agua", "lactose"],
  indicadores: ["metas", "calorias", "agua", "peso"],
};

/** Uma leitura serve a todas as abas; qualquer registro novo descarta a cópia. */
let cache: { key: string; at: number; days: Promise<DayMetrics[]> } | null = null;
function loadDays(patientId: string, ownerId: string, waterTarget: number | null) {
  const today = acreDateKey();
  const key = `${patientId}|${today}|${waterTarget}`;
  if (cache && cache.key === key && Date.now() - cache.at < 60_000) return cache.days;
  const from = acreAddDays(today, 1 - DAYS);
  const days = loadPeriodRaw(patientId, ownerId, from, today).then((p) =>
    buildDays(p.raw, from, today, {
      targets: resolveTargets(p.prefs, waterTarget),
      nowMs: Date.now(),
    }),
  );
  days.catch(() => {
    cache = null;
  });
  cache = { key, at: Date.now(), days };
  return days;
}

const fmt = (v: number, m: Metric) =>
  `${v.toLocaleString("pt-BR", { maximumFractionDigits: m.digits ?? 0 })}${m.unit === "%" ? "%" : m.unit ? ` ${m.unit}` : ""}`;
const short = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;
const weekday = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });

/**
 * Painel vivo da área: a cena mostra o dia escolhido e o gráfico traz os últimos 14 dias.
 * Passar o dedo ou o mouse por uma coluna muda a cena na hora.
 */
export function AreaPulse({
  area,
  start = 0,
  patientId,
  ownerId,
  waterTarget,
  revision,
}: {
  area: ClientSection;
  /** Qual medida abre primeiro (cada aba da área começa por uma). */
  start?: number;
  patientId: string;
  ownerId: string;
  waterTarget: number | null;
  revision: number;
}) {
  const keys = AREA[area];
  const [chosen, setChosen] = useState<Key | null>(null);
  const [days, setDays] = useState<DayMetrics[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shape, setShape] = useState<"barras" | "linha">("barras");
  const [peek, setPeek] = useState<number | null>(null);
  const [bump, setBump] = useState(0);
  const plot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const changed = () => {
      cache = null;
      setBump((n) => n + 1);
    };
    window.addEventListener(CARE_CHANGED_EVENT, changed);
    window.addEventListener("nv-intake-changed", changed);
    return () => {
      window.removeEventListener(CARE_CHANGED_EVENT, changed);
      window.removeEventListener("nv-intake-changed", changed);
    };
  }, []);
  useEffect(() => {
    let on = true;
    loadDays(patientId, ownerId, waterTarget).then(
      (d) => {
        if (!on) return;
        setDays(d);
        setFailed(false);
      },
      () => on && setFailed(true),
    );
    return () => {
      on = false;
    };
  }, [patientId, ownerId, waterTarget, revision, bump]);

  const key = chosen ?? keys[start % keys.length];
  const m = METRICS[key];
  const values = useMemo(() => (days ?? []).map((d) => m.get(d)), [days, m]);
  const filled = values.filter((v): v is number => v !== null);
  const last = values.length - 1;
  // Peso não é diário: sem medida hoje, vale a mais recente.
  const rest =
    key === "peso" ? values.reduce<number>((a, v, i) => (v !== null ? i : a), last) : last;
  const at = peek ?? rest;
  const day = days?.[at] ?? null;
  const value = values[at] ?? null;
  const goal = day ? (m.goal?.(day) ?? null) : null;
  const line = days?.length ? (m.goal?.(days[last]) ?? null) : null;
  const isWeight = key === "peso";
  const low = isWeight && filled.length ? Math.min(...filled) - 1 : 0;
  // Folga no alto para a etiqueta do dia não cobrir a coluna.
  const top = low + (Math.max(...filled, line ?? 0, low + 1) - low) * 1.14;
  const span = top - low;
  const ratio = value === null ? null : goal ? value / goal : (value - low) / (span / 1.14);
  const avg = filled.length ? filled.reduce((a, b) => a + b, 0) / filled.length : null;
  const hits = days?.filter((d, i) => {
    const g = m.goal?.(d);
    const v = values[i];
    return g && v !== null && v >= g;
  }).length;
  const when = !day ? "" : at === last ? "Hoje" : `${weekday(day.day)}, ${short(day.day)}`;

  // Linha: um ponto por dia com registro, na mesma escala das barras (0 a 100% da altura).
  const ink = `color-mix(in srgb, ${m.color} 82%, var(--foreground))`;
  const curve = values.map((v, i) =>
    v === null ? null : { x: i + 0.5, y: 100 - Math.max(1, ((v - low) / span) * 100) },
  );

  const pickAt = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box || !values.length) return;
    const i = Math.floor(((clientX - box.left) / box.width) * values.length);
    setPeek(Math.max(0, Math.min(last, i)));
  };

  return (
    <section aria-label={`Resumo vivo: ${m.label}`} className="nv-pulse">
      <div className="nv-pulse-scene nv-dark">
        <LiveScene
          kind={area === "batimentos" ? "pulse" : m.scene}
          value={ratio}
          color={m.color}
          items={day ? m.items?.(day) : undefined}
          label={`Animação de ${m.label.toLowerCase()}: ${value === null ? "sem registro" : fmt(value, m)}`}
        />
        <div className="pointer-events-none relative flex flex-col items-start p-4">
          <p className="text-[13px] font-semibold text-white/80">{m.label}</p>
          <p className="mt-1 text-[1.75rem] font-extrabold leading-none tracking-tight tabular-nums text-white">
            {value === null ? "Sem registro" : fmt(value, m)}
          </p>
          <p className="mt-1.5 text-xs font-medium text-white/75 first-letter:uppercase">
            {when}
            {goal ? ` · meta ${fmt(goal, m)}` : ""}
          </p>
        </div>
      </div>

      <div className="nv-pulse-chart">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Medida mostrada" className="flex flex-wrap gap-1">
            {keys.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={k === key}
                onClick={() => {
                  setChosen(k);
                  setPeek(null);
                }}
                className="nv-pulse-chip"
              >
                {METRICS[k].label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground max-sm:hidden">Últimos {DAYS} dias</p>
            <div role="group" aria-label="Forma do gráfico" className="flex gap-0.5">
              {(
                [
                  ["barras", ChartColumn, "Ver em barras"],
                  ["linha", ChartSpline, "Ver em linha"],
                ] as const
              ).map(([v, Icon, name]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={shape === v}
                  aria-label={name}
                  title={name}
                  onClick={() => setShape(v)}
                  className="nv-pulse-chip !px-2"
                >
                  <Icon size={16} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          ref={plot}
          role="slider"
          tabIndex={0}
          aria-label={`${m.label} por dia`}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, last)}
          aria-valuenow={Math.max(0, at)}
          aria-valuetext={`${when}: ${value === null ? "sem registro" : fmt(value, m)}`}
          onPointerMove={(e) => pickAt(e.clientX)}
          onPointerDown={(e) => pickAt(e.clientX)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPeek(null)}
          onBlur={() => setPeek(null)}
          onKeyDown={(e) => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!step) return;
            e.preventDefault();
            setPeek(Math.max(0, Math.min(last, at + step)));
          }}
          className="nv-pulse-plot"
        >
          {line && !isWeight ? (
            <span className="nv-pulse-goal" style={{ bottom: `${(line / top) * 100}%` }}>
              <em>meta {fmt(line, m)}</em>
            </span>
          ) : null}
          {(days ?? Array.from({ length: DAYS }, () => null)).map((d, i) => {
            const v = values[i] ?? null;
            const g = d ? m.goal?.(d) : null;
            const done = v !== null && g ? v >= g : false;
            return (
              <span key={d?.day ?? i} className="nv-pulse-col" data-on={i === at}>
                {i === at && v !== null && (
                  <b
                    className="nv-pulse-tag"
                    data-line={shape === "linha" || undefined}
                    style={{ bottom: `min(${((v - low) / span) * 100}%, 100% - 1.25rem)` }}
                  >
                    {fmt(v, m)}
                  </b>
                )}
                <i
                  key={key}
                  hidden={shape === "linha" && v !== null}
                  data-empty={v === null}
                  style={{
                    height: v === null ? "4px" : `${Math.max(3, ((v - low) / span) * 100)}%`,
                    background: v === null ? undefined : ink,
                    opacity: v === null || done || !g ? undefined : 0.5,
                    animationDelay: `${i * 22}ms`,
                  }}
                />
              </span>
            );
          })}
          {shape === "linha" && filled.length > 0 && (
            <>
              <svg
                key={key}
                viewBox={`0 0 ${values.length} 100`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 size-full"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`nv-area-${key}`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor={m.color} stopOpacity="0.35" />
                    <stop offset="1" stopColor={m.color} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {runs(curve).map((run) => (
                  <g key={run[0].x} className="nv-col-fade">
                    <path
                      d={`${smoothPath(run)}L${run[run.length - 1].x},100L${run[0].x},100Z`}
                      fill={`url(#nv-area-${key})`}
                    />
                    <path
                      d={smoothPath(run)}
                      fill="none"
                      stroke={ink}
                      strokeWidth={2}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
              </svg>
              {curve.map(
                (p, i) =>
                  p && (
                    <span
                      key={i}
                      aria-hidden="true"
                      className="nv-pulse-dot"
                      data-on={i === at}
                      style={{
                        left: `${(p.x / values.length) * 100}%`,
                        top: `${p.y}%`,
                        background: ink,
                      }}
                    />
                  ),
              )}
            </>
          )}
          {!filled.length && (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted-foreground">
              {failed
                ? "Não foi possível ler os seus registros agora."
                : days
                  ? `Nenhum registro de ${m.label.toLowerCase()} em ${DAYS} dias. O primeiro já aparece aqui.`
                  : "Lendo os seus registros…"}
            </p>
          )}
        </div>
        <div className="nv-pulse-axis" aria-hidden="true">
          {(days ?? []).map((d, i) => (
            <span key={d.day} data-on={i === at}>
              {d.day.slice(8)}
            </span>
          ))}
        </div>
        <dl className="nv-pulse-facts">
          <div>
            <dt>Média</dt>
            <dd>{avg === null ? "sem dados" : fmt(avg, m)}</dd>
          </div>
          <div>
            <dt>{isWeight ? "Menor" : "Maior"}</dt>
            <dd>
              {filled.length
                ? fmt(isWeight ? Math.min(...filled) : Math.max(...filled), m)
                : "sem dados"}
            </dd>
          </div>
          <div>
            <dt>Dias com registro</dt>
            <dd>
              {filled.length} de {DAYS}
            </dd>
          </div>
          {m.goal ? (
            <div>
              <dt>Dias na meta</dt>
              <dd>{hits ?? 0}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </section>
  );
}
