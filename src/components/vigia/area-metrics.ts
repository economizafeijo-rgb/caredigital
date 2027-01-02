import { useIntakeBump } from "./useIntakeBump";
import { URINE_GUESS } from "@/lib/body-engine";
import { jarLevel } from "./objects/jar";
import { colorOf, readUrineNote } from "@/lib/urine-guide";
import { useEffect, useState } from "react";
import { acreAddDays, acreDateKey } from "@/lib/acre-time";
import { supabase } from "@/integrations/supabase/client";
import { CARE_CHANGED_EVENT } from "@/lib/care-sync";
import type { ClientSection } from "@/lib/client-pages";
import { buildDays, dayLoad, goalsMetPct, type DayMetrics } from "@/lib/day-metrics";
import { SODIUM_LIMIT_MG } from "@/lib/excess";
import { loadPeriodRaw, resolveTargets, type PeriodData } from "@/lib/period-data";
import { intakesFor, valueIn, valueText, type Focus } from "@/lib/consumed";
import type { SceneItem, SceneKind } from "./LiveScene";
import type { ObjectKind } from "./objects/RealObject";

export const DAYS = 14;
const WEEK_MOVE_GOAL = 150;

export type Metric = {
  label: string;
  unit: string;
  color: string;
  scene: SceneKind | "run";
  /** Objeto 3D que mostra a medida; sem ele vale a cena desenhada. */
  object?: ObjectKind;
  digits?: number;
  get: (d: DayMetrics) => number | null;
  goal?: (d: DayMetrics) => number | null;
  /** Quanto o objeto 3D enche, quando não é a fração da meta. */
  fill?: (d: DayMetrics) => number;
  /** Cor do objeto naquele dia, quando o registro diz a cor (urina). */
  tint?: (d: DayMetrics) => string | undefined;
  /** Complemento da legenda do dia. */
  extra?: (d: DayMetrics) => string;
  items?: (d: DayMetrics) => SceneItem[];
  /** Registros por trás da medida: abrem ao tocar numa data. */
  focus?: Focus;
};
export type MetricKey =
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
  | "sodio"
  | "acucar"
  | "peso"
  | "miccao"
  | "cafeina"
  | "lactose"
  | "alcool";

/** Total urinado no dia; ida sem ml entra com o volume usual da opção marcada. */
export function urineOf(d: DayMetrics) {
  const log = d.extras?.urineLog ?? [];
  return {
    ml: log.reduce((t, u) => t + (u.ml ?? URINE_GUESS[u.volume ?? ""] ?? URINE_GUESS.moderado), 0),
    exact: log.every((u) => u.ml),
  };
}

/** Cor da última urina do dia que teve a cor marcada. */
export function urineTint(d: DayMetrics) {
  const colored = (d.extras?.urineLog ?? [])
    .map((u) => ({ at: Date.parse(u.at), c: colorOf(readUrineNote(u.notes).color) }))
    .filter((u) => u.c)
    .sort((a, b) => b.at - a.at);
  return colored[0]?.c?.hex;
}

const some = (v: number | null | undefined) => (v && v > 0 ? v : null);
const target = (d: DayMetrics, metric: string) =>
  some(d.goals.find((g) => g.metric === metric)?.target);
const GOAL_COLORS = ["#3fe0c8", "#38bdf8", "#fbbf24", "#a5b4fc", "#fb7185", "#c084fc", "#fb923c"];
const doses = (taken: number, planned: number, color: string) => [
  { label: "tomada", value: taken, color },
  { label: "pendente", value: Math.max(0, planned - taken), color },
];
/** Uma peça por alimento consumido no dia, com a foto dele e o tamanho pelo valor. */
const eaten = (focus: Focus, color: string) => (d: DayMetrics) =>
  intakesFor(d, focus)
    .sort((a, b) => valueIn(focus, b) - valueIn(focus, a))
    .slice(0, 20)
    .map((x) => ({
      id: x.id,
      label: x.name,
      value: valueIn(focus, x),
      color,
      note: valueText(focus, x),
    }));

export const METRICS: Record<MetricKey, Metric> = {
  metas: {
    label: "Metas do dia",
    unit: "%",
    color: "#3fe0c8",
    scene: "rings",
    object: "rings",
    focus: "tudo",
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
    object: "glass",
    focus: "agua",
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
    object: "pills",
    focus: "medicacao",
    get: (d) => some(d.medication.taken),
    goal: (d) => some(d.medication.planned),
    items: (d) => doses(d.medication.taken, d.medication.planned, "#fb7185"),
  },
  suplementos: {
    label: "Suplementos tomados",
    unit: "",
    color: "#c084fc",
    scene: "pills",
    object: "supplement",
    focus: "suplementos",
    get: (d) => some(d.supplements.taken),
    goal: (d) => some(d.supplements.planned),
    items: (d) => doses(d.supplements.taken, d.supplements.planned, "#c084fc"),
  },
  calorias: {
    label: "Calorias",
    unit: "kcal",
    color: "#fbbf24",
    scene: "food",
    object: "meal",
    get: (d) => some(d.kcal),
    goal: (d) => target(d, "calorias"),
    items: eaten("calorias", "#fbbf24"),
    focus: "calorias",
  },
  proteina: {
    label: "Proteína",
    unit: "g",
    color: "#fb7185",
    scene: "food",
    object: "eggs",
    get: (d) => some(d.protein),
    goal: (d) => target(d, "proteina"),
    items: eaten("proteina", "#fb7185"),
    focus: "proteina",
  },
  carbo: {
    label: "Carboidrato",
    unit: "g",
    color: "#fbbf24",
    scene: "food",
    object: "bread",
    get: (d) => some(d.carbs),
    items: eaten("carbs", "#fbbf24"),
    focus: "carbs",
  },
  gordura: {
    label: "Gordura",
    unit: "g",
    color: "#a5b4fc",
    scene: "food",
    object: "oil",
    get: (d) => some(d.fat),
    items: eaten("gordura", "#a5b4fc"),
    focus: "gordura",
  },
  sodio: {
    label: "Sódio",
    unit: "mg",
    color: "#7dd3fc",
    scene: "food",
    object: "salt",
    get: (d) => some(dayLoad(d).sodiumMg),
    goal: () => SODIUM_LIMIT_MG,
    items: eaten("sodio", "#7dd3fc"),
    focus: "sodio",
  },
  acucar: {
    label: "Açúcar",
    unit: "g",
    color: "#f9a8d4",
    scene: "food",
    object: "sugar",
    get: (d) => some(dayLoad(d).sugarG),
    goal: (d) => Math.max(25, Math.round(((target(d, "calorias") ?? 2000) * 0.1) / 4)),
    items: eaten("acucar", "#f9a8d4"),
    focus: "acucar",
  },
  peso: {
    label: "Peso",
    unit: "kg",
    color: "#e879f9",
    scene: "scale",
    object: "scale",
    digits: 1,
    get: (d) => some(d.weightKg),
  },
  miccao: {
    label: "Idas ao banheiro",
    unit: "",
    color: "#facc15",
    scene: "liquid",
    object: "jar",
    focus: "miccao",
    get: (d) => some(d.extras?.urine),
    fill: (d) => jarLevel(urineOf(d).ml),
    tint: urineTint,
    extra: (d) => {
      const { ml, exact } = urineOf(d);
      return ml ? `${exact ? "" : "cerca de "}${ml.toLocaleString("pt-BR")} ml no total` : "";
    },
  },
  cafeina: {
    label: "Cafeína",
    unit: "mg",
    color: "#d6a06a",
    scene: "liquid",
    object: "mug",
    focus: "cafeina",
    get: (d) => some(d.extras?.caffeineMg),
  },
  lactose: {
    label: "Lactose",
    unit: "g",
    color: "#e2e8f0",
    scene: "liquid",
    object: "milk",
    digits: 1,
    get: (d) => some(d.extras?.lactoseG),
  },
  alcool: {
    label: "Álcool",
    unit: "g",
    color: "#f472b6",
    scene: "liquid",
    object: "wine",
    digits: 1,
    get: (d) => some(d.extras?.alcoholG),
  },
};

/**
 * Área de um serviço mostra só a medida dela; as áreas gerais reúnem várias.
 * A primeira é a que abre em todas as abas.
 */
export const AREA_METRICS: Record<ClientSection, MetricKey[]> = {
  hoje: ["metas", "agua", "sono", "atividade"],
  agenda: ["metas", "medicacao", "suplementos", "agua"],
  historico: ["metas", "agua", "calorias", "sono", "atividade"],
  medicacao: ["medicacao"],
  suplementos: ["suplementos"],
  hidratacao: ["agua"],
  alimentacao: ["calorias", "proteina", "carbo", "gordura", "sodio", "acucar"],
  cardapios: ["calorias", "proteina", "carbo", "gordura"],
  atividade: ["atividade", "distancia"],
  batimentos: ["atividade", "sono"],
  peso: ["peso"],
  medidas: ["peso"],
  sono: ["sono"],
  integrado: ["metas", "agua", "miccao", "cafeina", "lactose", "sono"],
  miccao: ["miccao"],
  cafeina: ["cafeina"],
  lactose: ["lactose"],
  alcool: ["alcool"],
  sintomas: ["sono", "agua", "lactose"],
  indicadores: ["metas", "calorias", "agua", "peso"],
};

/**
 * Áreas sem painel vivo: nas três primeiras ele mostraria a medida de outra área;
 * em Peso, Cardápios e Dietas ele repetiria um gráfico que já existe.
 */
export const NO_PULSE = new Set<ClientSection>([
  "sintomas",
  "batimentos",
  "medidas",
  "peso",
  "cardapios",
]);

/** Uma leitura serve a todas as abas; qualquer registro novo descarta a cópia. */
let cache: { key: string; at: number; days: Promise<DayMetrics[]> } | null = null;
let recent: { key: string; at: number; data: Promise<PeriodData> } | null = null;
/** Registros crus dos últimos 14 dias; o peso ao vivo parte da mesma leitura. */
export function loadRecent(patientId: string, ownerId: string): Promise<PeriodData> {
  const today = acreDateKey();
  const key = `${patientId}|${today}`;
  if (recent && recent.key === key && Date.now() - recent.at < 60_000) return recent.data;
  const data = loadPeriodRaw(patientId, ownerId, acreAddDays(today, 1 - DAYS), today);
  data.catch(() => {
    recent = null;
  });
  recent = { key, at: Date.now(), data };
  return data;
}
/** Registro novo: a próxima leitura vai ao banco. */
if (typeof window !== "undefined")
  for (const e of [CARE_CHANGED_EVENT, "nv-intake-changed"])
    window.addEventListener(e, () => {
      recent = null;
      cache = null;
    });
function loadDays(patientId: string, ownerId: string, waterTarget: number | null) {
  const today = acreDateKey();
  const key = `${patientId}|${today}|${waterTarget}`;
  if (cache && cache.key === key && Date.now() - cache.at < 60_000) return cache.days;
  const from = acreAddDays(today, 1 - DAYS);
  const days = loadRecent(patientId, ownerId).then((p) =>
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

export const fmt = (v: number, m: Metric) =>
  `${v.toLocaleString("pt-BR", { maximumFractionDigits: m.digits ?? 0 })}${m.unit === "%" ? "%" : m.unit ? ` ${m.unit}` : ""}`;
export const short = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;
export const weekday = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });

/** Os últimos 14 dias do usuário, atualizados a cada registro novo. */
export function useAreaDays(
  patientId: string,
  ownerId: string,
  waterTarget: number | null,
  revision: number,
) {
  const [days, setDays] = useState<DayMetrics[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [bump, setBump] = useState(0);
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
  return { days, failed };
}

/** Dias já carregados para uma tela que só conhece o usuário; aproveita a leitura feita pelas áreas. */
export function useMealDays(patientId?: string) {
  const [days, setDays] = useState<DayMetrics[] | null>(null);
  const bump = useIntakeBump();
  useEffect(() => {
    if (!patientId) return;
    let on = true;
    const load = async () => {
      if (cache?.key.startsWith(`${patientId}|${acreDateKey()}|`)) return cache.days;
      const { data } = await supabase.auth.getSession();
      return data.session ? loadDays(patientId, data.session.user.id, null) : null;
    };
    // Sem as metas a refeição continua podendo ser registrada: só o comparativo não aparece.
    load().then(
      (d) => on && setDays(d),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [patientId, bump]);
  return days;
}

/** Texto que alguns objetos leem: doses "2/5", metas "80/45/60" ou o peso no visor. */
export function objectText(
  key: MetricKey,
  m: Metric,
  day: DayMetrics | null,
  value: number | null,
) {
  if (!day) return undefined;
  const items = m.items?.(day) ?? [];
  if (key === "medicacao" || key === "suplementos")
    return `${items[0]?.value ?? 0}/${(items[0]?.value ?? 0) + (items[1]?.value ?? 0)}`;
  if (key === "metas")
    return items
      .slice(0, 3)
      .map((i) => Math.round(i.value))
      .join("/");
  if (key === "peso" && value !== null) return value.toFixed(1);
  return undefined;
}
