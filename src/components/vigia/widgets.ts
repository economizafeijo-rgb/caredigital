import { useCallback, useSyncExternalStore } from "react";
import type { ClientSection } from "@/lib/client-pages";
import type { DayMetrics } from "@/lib/day-metrics";
import { fmt, METRICS, objectText, type MetricKey } from "./area-metrics";
import type { MenuArt } from "./MenuIcon";
import type { ObjectKind } from "./objects/RealObject";

/** Ferramentas que não medem nada: horários, timer, respiração e clima. */
export type ToolKey = "proximos" | "pesovivo" | "timer" | "respirar" | "clima";
export type WidgetKey = MetricKey | ToolKey;
export type Widget = {
  key: WidgetKey;
  title: string;
  area: ClientSection;
  art: MenuArt;
  object?: ObjectKind;
  /** Cor das ferramentas; as medidas usam a cor da própria medida. */
  color?: string;
};
/** Um widget por função de acompanhamento da plataforma, mais as ferramentas do dia. */
export const WIDGETS: Widget[] = [
  { key: "proximos", title: "Próximos", area: "agenda", art: "agenda", color: "#3fe0c8" },
  { key: "pesovivo", title: "Balança ao vivo", area: "peso", art: "peso", color: "#14b8a6" },
  { key: "agua", title: "Hidratação", area: "hidratacao", art: "hidratacao", object: "glass" },
  {
    key: "calorias",
    title: "Refeições",
    area: "alimentacao",
    art: "alimentacao",
    object: "meal",
  },
  { key: "sodio", title: "Sódio", area: "alimentacao", art: "alimentacao", object: "salt" },
  { key: "acucar", title: "Açúcar", area: "alimentacao", art: "alimentacao", object: "sugar" },
  { key: "medicacao", title: "Medicação", area: "medicacao", art: "medicacao", object: "pills" },
  {
    key: "suplementos",
    title: "Suplementos",
    area: "suplementos",
    art: "suplementos",
    object: "supplement",
  },
  { key: "metas", title: "Metas", area: "indicadores", art: "indicadores", object: "rings" },
  { key: "sono", title: "Sono", area: "sono", art: "sono", object: "moon" },
  { key: "atividade", title: "Atividade", area: "atividade", art: "atividade", object: "dumbbell" },
  { key: "peso", title: "Peso", area: "peso", art: "peso", object: "scale" },
  { key: "miccao", title: "Micção", area: "miccao", art: "miccao", object: "jar" },
  { key: "cafeina", title: "Cafeína", area: "cafeina", art: "cafeina", object: "mug" },
  { key: "lactose", title: "Lactose", area: "lactose", art: "lactose", object: "milk" },
  { key: "alcool", title: "Álcool", area: "alcool", art: "alcool", object: "wine" },
  { key: "timer", title: "Timer", area: "cardapios", art: "timer", color: "#f97316" },
  { key: "respirar", title: "Respiração", area: "sono", art: "respirar", color: "#a5b4fc" },
  { key: "clima", title: "Clima", area: "hidratacao", art: "clima", color: "#fbbf24" },
];
export const isTool = (key: WidgetKey): key is ToolKey => !(key in METRICS);
export const widgetColor = (key: WidgetKey) =>
  isTool(key) ? (widgetOf(key).color ?? "#3fe0c8") : METRICS[key].color;
const KEYS = WIDGETS.map((w) => w.key);
export const widgetOf = (key: WidgetKey) => WIDGETS.find((w) => w.key === key) as Widget;

/** Posição na tela em fração da área livre, para valer em qualquer tamanho de janela. */
export type Spot = { x: number; y: number; small: boolean };
export type WidgetLayout = {
  order: WidgetKey[];
  /** Minimizados pela pessoa. */
  mini: Partial<Record<WidgetKey, boolean>>;
  floats: Partial<Record<WidgetKey, Spot>>;
  /** Barra lateral recolhida: fica só uma aba fina na borda. */
  closed?: boolean;
  /** Lugar do botão flutuante no celular. */
  dock?: Spot;
};
const EMPTY: WidgetLayout = { order: KEYS, mini: {}, floats: {} };

const frac = (v: unknown) => Math.max(0, Math.min(1, Number(v) || 0));
export function cleanLayout(raw: unknown): WidgetLayout {
  if (!raw || typeof raw !== "object") return EMPTY;
  const r = raw as Partial<WidgetLayout>;
  const known = (Array.isArray(r.order) ? r.order : []).filter((k) => KEYS.includes(k));
  const order = [...new Set([...known, ...KEYS])];
  // Quem já tinha arrumado os widgets vê o peso ao vivo perto do começo, não no fim da fila.
  if (known.length && !known.includes("pesovivo"))
    order.splice(1, 0, ...order.splice(order.indexOf("pesovivo"), 1));
  const floats: WidgetLayout["floats"] = {};
  const mini: WidgetLayout["mini"] = {};
  for (const k of KEYS) {
    const f = r.floats?.[k];
    if (f) floats[k] = { x: frac(f.x), y: frac(f.y), small: Boolean(f.small) };
    if (typeof r.mini?.[k] === "boolean") mini[k] = r.mini[k];
  }
  return {
    order,
    mini,
    floats,
    ...(r.closed === true ? { closed: true } : {}),
    ...(r.dock ? { dock: { x: frac(r.dock.x), y: frac(r.dock.y), small: true } } : {}),
  };
}
export function moveKey(order: WidgetKey[], key: WidgetKey, to: number): WidgetKey[] {
  const rest = order.filter((k) => k !== key);
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, key);
  return rest;
}

/* Uma arrumação só para todas as telas: o quadro e a barra lateral mudam juntos. */
const layouts = new Map<string, WidgetLayout>();
const subs = new Set<() => void>();
function layoutOf(store: string): WidgetLayout {
  let l = layouts.get(store);
  if (!l) {
    try {
      l = cleanLayout(JSON.parse(window.localStorage.getItem(store) ?? "null"));
    } catch {
      l = EMPTY;
    }
    layouts.set(store, l);
  }
  return l;
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** Arrumação dos widgets, guardada neste aparelho para cada pessoa. */
export function useWidgets(patientId: string | undefined) {
  const store = `nextvita.widgets.${patientId ?? ""}`;
  const layout = useSyncExternalStore(
    subscribe,
    () => (patientId ? layoutOf(store) : EMPTY),
    () => EMPTY,
  );
  const change = useCallback(
    (edit: (l: WidgetLayout) => WidgetLayout) => {
      const next = edit(layoutOf(store));
      layouts.set(store, next);
      try {
        window.localStorage.setItem(store, JSON.stringify(next));
      } catch {
        // Sem espaço ou navegação privada: a arrumação vale só nesta visita.
      }
      subs.forEach((f) => f());
    },
    [store],
  );
  return { layout, change };
}

export type WidgetValue = {
  text: string;
  sub: string;
  ratio: number | null;
  objectText?: string;
};
/** Valor de hoje; peso e sono usam o último registro, porque não mudam a cada hora. */
export function widgetValue(key: MetricKey, days: DayMetrics[] | null): WidgetValue {
  const m = METRICS[key];
  if (!days?.length) return { text: "…", sub: "Lendo registros", ratio: null };
  const today = days[days.length - 1];
  let day = today;
  if (m.get(day) === null && (key === "peso" || key === "sono"))
    day = [...days].reverse().find((d) => m.get(d) !== null) ?? day;
  const v = m.get(day);
  const goal = m.goal?.(day) ?? null;
  const when = day === today ? "hoje" : `em ${day.day.slice(8)}/${day.day.slice(5, 7)}`;
  const dose = key === "medicacao" || key === "suplementos";
  return {
    text: dose
      ? goal || v
        ? `${v ?? 0} de ${Math.max(goal ?? 0, v ?? 0)}`
        : "Sem dose"
      : v === null
        ? "Sem registro"
        : fmt(v, m),
    sub: dose ? "doses hoje" : goal && key !== "metas" ? `${when} · meta ${fmt(goal, m)}` : when,
    // Peso não tem barra de progresso, mas o objeto precisa de um nível para aparecer.
    ratio: v === null ? 0 : (m.fill?.(day) ?? (goal ? v / goal : 0.6)),
    objectText: objectText(key, m, day, v),
  };
}
