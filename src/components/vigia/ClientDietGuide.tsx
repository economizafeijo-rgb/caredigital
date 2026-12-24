import { ink } from "@/lib/ink";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Ban,
  Check,
  ExternalLink,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import {
  adherence,
  diaryText,
  dietGuides,
  guideByKey,
  suggestedGuides,
  verdictColors,
  verdictFor,
  verdictLabels,
  type DailyGoal,
  type DietGuide,
  type GuideKey,
  type Verdict,
} from "@/lib/diet-guides";
import { ingredientById, ingredients, portionNutrition } from "@/lib/nutrition-catalog";
import { sodiumPer100, sugarPer100 } from "@/lib/nutrition-risk";
import { CountText } from "./CountText";
import { useDailyNutrition, type DailyNutrition } from "./DailyNutritionPanel";
import { FoodThumb } from "./FoodArt";

const HISTORY_DAYS = 14;
const MEAL_TYPES = [
  ["cafe_manha", "Café"],
  ["almoco", "Almoço"],
  ["lanche", "Lanche"],
  ["jantar", "Jantar"],
  ["ceia", "Ceia"],
] as const;
type MealType = (typeof MEAL_TYPES)[number][0];
type Item = [string, number];
type View = "alimentos" | "cardapio" | "prato" | "orientacoes";

const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const nameOf = (id: string) => ingredientById.get(id)?.name ?? id;
const shortName = (id: string) => nameOf(id).split(",")[0]!;

const mealNow = (): MealType => {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Rio_Branco",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date()),
  );
  return h < 10
    ? "cafe_manha"
    : h >= 11 && h < 15
      ? "almoco"
      : h >= 18 && h < 21
        ? "jantar"
        : h >= 21 || h < 5
          ? "ceia"
          : "lanche";
};

function totalsOf(items: Item[]) {
  return items.reduce(
    (t, [id, grams]) => {
      const food = ingredientById.get(id);
      if (!food) return t;
      const n = portionNutrition(food, grams);
      return {
        kcal: t.kcal + (n.kcal ?? 0),
        protein: t.protein + (n.protein ?? 0),
        carbs: t.carbs + (n.carbs ?? 0),
        fiber: t.fiber + (n.fiber ?? 0),
      };
    },
    { kcal: 0, protein: 0, carbs: 0, fiber: 0 },
  );
}

/** Valor do dia para cada meta, calculado do diário. */
function measure(
  goal: DailyGoal,
  entries: DailyNutrition["entries"],
  target: DailyNutrition["target"],
) {
  let value = 0;
  for (const e of entries) {
    if (goal.metric === "kcal")
      value += e.direct?.kcal ?? e.foods.reduce((a, f) => a + f.nutrients.kcal, 0);
    else if (goal.metric === "protein")
      value += e.direct?.protein ?? e.foods.reduce((a, f) => a + f.nutrients.protein, 0);
    else if (goal.metric === "fiber")
      value += e.direct?.fiber ?? e.foods.reduce((a, f) => a + f.nutrients.fiber, 0);
    else if (goal.metric === "sodium")
      for (const f of e.foods) value += ((sodiumPer100[f.id] ?? 0) * f.grams) / 100;
    else if (goal.metric === "sugar")
      for (const f of e.foods) value += ((sugarPer100[f.id] ?? 0) * f.grams) / 100;
  }
  if (goal.metric === "meals")
    value = entries.filter((e) => e.entryType !== "beverage" && e.foods.length).length;
  const limit =
    goal.value ??
    (goal.metric === "kcal" ? target.kcal : goal.metric === "protein" ? target.protein : 0);
  return { value, limit };
}
const unitOf = (m: DailyGoal["metric"]) =>
  m === "kcal" ? "kcal" : m === "sodium" ? "mg" : m === "meals" ? "" : "g";

function foodsOf(entries: DailyNutrition["entries"]) {
  return entries.flatMap((e) => e.foods.map((f) => ({ id: f.id, name: f.name.split(",")[0]! })));
}
const scoreColor = (s: number | null) =>
  s === null ? "#64748b" : s >= 70 ? "#10b981" : s >= 45 ? "#f59e0b" : "#f43f5e";

function ScoreRing({ score, color }: { score: number | null; color: string }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative size-32 shrink-0"
      role="img"
      aria-label={
        score === null ? "Sem alimentos avaliados hoje" : `Aderência de hoje: ${score} de 100`
      }
    >
      <svg viewBox="0 0 112 112" className="size-full -rotate-90">
        <circle cx="56" cy="56" r={r} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (score ?? 0) / 100)}
          className="transition-[stroke-dashoffset,stroke] duration-1000 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <strong className="font-display text-3xl font-extrabold tabular-nums">
          <CountText>{String(score ?? "—")}</CountText>
        </strong>
        <span className="text-[10px] font-semibold text-muted-foreground">hoje</span>
      </div>
    </div>
  );
}

export function ClientDietGuide({
  patientId,
  ownerId,
  revision = 0,
  onLogged,
}: {
  patientId: string;
  ownerId: string;
  revision?: number;
  onLogged?: () => void;
}) {
  const data = useDailyNutrition(patientId, ownerId, revision, HISTORY_DAYS);
  const [conditions, setConditions] = useState<string[]>([]);
  const storageKey = `nv-diet-guide:${patientId}`;
  const [chosen, setChosen] = useState<GuideKey | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(storageKey) as GuideKey | null;
    return saved && guideByKey.has(saved) ? saved : null;
  });
  const [view, setView] = useState<View>("alimentos");
  const [filter, setFilter] = useState<Verdict | "todos">("todos");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [plate, setPlate] = useState<Item[]>([]);
  const [pending, setPending] = useState<{
    title: string;
    items: Item[];
    fromPlate?: boolean;
  } | null>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (supabase as any)
      .from("care_patients")
      .select("health_conditions")
      .eq("id", patientId)
      .maybeSingle()
      .then(
        (r: any) =>
          alive &&
          setConditions(Array.isArray(r.data?.health_conditions) ? r.data.health_conditions : []),
      );
    return () => {
      alive = false;
    };
  }, [patientId]);

  const suggested = useMemo(
    () => suggestedGuides(data.objective, conditions),
    [data.objective, conditions],
  );
  const guide: DietGuide = guideByKey.get(chosen ?? suggested[0] ?? "emagrecimento")!;
  const choose = (key: GuideKey) => {
    setChosen(key);
    window.localStorage.setItem(storageKey, key);
    setFilter("todos");
    setQuery("");
  };

  const byDay = useMemo(() => {
    const today = Date.parse(acreDateKey() + "T12:00:00-05:00");
    return Array.from({ length: HISTORY_DAYS }, (_, i) => {
      const key = acreDateKey(today - (HISTORY_DAYS - 1 - i) * 86_400_000);
      return { key, entries: data.entries.filter((e) => acreDateKey(e.at) === key) };
    });
  }, [data.entries]);
  const history = useMemo(
    () => byDay.map((d) => ({ ...d, ...adherence(guide, foodsOf(d.entries)) })),
    [byDay, guide],
  );
  const today = history[history.length - 1]!;
  const picked = history.find((d) => d.key === day) ?? today;
  const scored = history.filter((d) => d.score !== null);
  const average = scored.length
    ? Math.round(scored.reduce((a, d) => a + d.score!, 0) / scored.length)
    : null;

  const cards = useMemo(() => {
    const q = plain(query.trim());
    if (q.length >= 2)
      return ingredients
        .filter((f) => !f.id.endsWith("_sem_sal") && plain(f.name).includes(q))
        .slice(0, 24)
        .map((f) => ({
          id: f.id,
          verdict: verdictFor(guide, f.id),
          why:
            guide.foods.prefer
              .concat(guide.foods.moderate, guide.foods.avoid)
              .find((x) => x.id === f.id)?.why ?? "",
        }));
    return (["prefer", "moderate", "avoid"] as Verdict[])
      .filter((v) => filter === "todos" || filter === v)
      .flatMap((v) =>
        guide.foods[v].map((x) => ({ id: x.id, verdict: v as Verdict | null, why: x.why })),
      );
  }, [guide, filter, query]);

  const addToPlate = (id: string, grams: number) => {
    setPlate((p) =>
      p.some(([x]) => x === id)
        ? p.map(([x, g]) => (x === id ? [x, g + grams] : [x, g]))
        : [...p, [id, grams]],
    );
    toast.success(`${shortName(id)} no prato`);
  };

  const caution = conditions.filter((c) =>
    ["Doença renal", "Gestante ou amamentando", "Doença no fígado", "Alergia alimentar"].includes(
      c,
    ),
  );
  const plateTotals = totalsOf(plate);
  const plateCheck = adherence(
    guide,
    plate.map(([id]) => ({ id, name: shortName(id) })),
  );
  const accent = guide.color;

  return (
    <div className="flex min-w-0 flex-col gap-3 pb-4">
      <div
        role="tablist"
        aria-label="Objetivo ou condição"
        className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]"
      >
        {[...dietGuides]
          .sort((a, b) => Number(suggested.includes(b.key)) - Number(suggested.includes(a.key)))
          .map((g) => {
            const on = g.key === guide.key;
            return (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => choose(g.key)}
                className="relative shrink-0 rounded-xl border px-3.5 py-2 text-left transition hover:-translate-y-0.5 active:scale-95 motion-reduce:transform-none"
                style={{
                  borderColor: on ? g.color : "var(--border)",
                  background: on
                    ? `color-mix(in srgb, ${g.color} 16%, var(--card))`
                    : "var(--card)",
                }}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-bold">
                  <i className="size-2 rounded-full" style={{ background: g.color }} />
                  {g.short}
                </span>
                <span className="block text-[10px] text-muted-foreground">
                  {suggested.includes(g.key) ? "Sugerido pelo seu cadastro" : "Ver orientações"}
                </span>
              </button>
            );
          })}
      </div>

      {caution.length > 0 && (
        <p
          role="alert"
          className="flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-snug"
        >
          <AlertTriangle size={16} className="shrink-0 text-amber-500" />
          Seu cadastro informa {caution.join(", ").toLowerCase()}. Este guia geral não considera
          essa condição: confirme as escolhas com nutricionista ou médico.
        </p>
      )}

      <section
        key={guide.key}
        className="nv-rise grid gap-4 rounded-2xl border border-border p-4 sm:p-5 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.1fr)]"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 14%, var(--card)), var(--card) 55%)`,
        }}
      >
        <ScoreRing score={today.score} color={scoreColor(today.score)} />
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Meu plano
          </p>
          <h2 className="font-display text-2xl font-extrabold leading-tight">{guide.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{guide.headline}</p>
          <p className="mt-2 text-xs">
            {today.score === null
              ? "Registre o que comer hoje e a aderência aparece aqui."
              : `${today.prefer} ${today.prefer === 1 ? "escolha recomendada" : "escolhas recomendadas"} · ${today.moderate} com moderação · ${today.avoid} a evitar`}
          </p>
          {today.avoided.length > 0 && (
            <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
              Atenção hoje: {today.avoided.join(", ")}
            </p>
          )}
        </div>
        <ul className="flex min-w-0 flex-col justify-center gap-2.5">
          {guide.goals.map((goal) => {
            const { value, limit } = measure(goal, today.entries, data.target);
            const pct = limit ? Math.min(100, (value / limit) * 100) : 0;
            const over = goal.kind === "max" && value > limit;
            const done = goal.kind === "min" && value >= limit;
            return (
              <li key={goal.label}>
                <p className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold">{goal.label}</span>
                  <span
                    className={`tabular-nums ${over ? "font-bold text-rose-600 dark:text-rose-400" : done ? "font-bold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
                  >
                    {nf(value)} {goal.kind === "max" ? "de até" : "de"} {nf(limit)}{" "}
                    {unitOf(goal.metric)}
                  </span>
                </p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-[width] duration-700 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: over ? "#f43f5e" : done ? "#10b981" : accent,
                    }}
                  />
                </div>
              </li>
            );
          })}
          <li className="text-[10px] text-muted-foreground">
            Estimativas pelo que está no diário. Açúcar e sódio contam só alimentos com dado na
            tabela.
          </li>
        </ul>
      </section>

      <section
        aria-label="Acompanhamento de 14 dias"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold">Acompanhamento de 14 dias</h3>
          <p className="text-xs text-muted-foreground">
            {average === null
              ? "Sem registros avaliados"
              : `Média ${average} · ${scored.length} ${scored.length === 1 ? "dia" : "dias"} com registro`}
          </p>
        </div>
        <div className="mt-3 flex h-28 items-end gap-1 sm:gap-2" onMouseLeave={() => setDay(null)}>
          {history.map((d, i) => (
            <button
              key={`${guide.key}-${d.key}`}
              type="button"
              onMouseEnter={() => setDay(d.key)}
              onFocus={() => setDay(d.key)}
              onClick={() => setDay(d.key)}
              aria-label={`${d.key.slice(8)}/${d.key.slice(5, 7)}: ${d.score === null ? "sem registro" : `${d.score} de 100`}`}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            >
              <span
                className="nv-bar w-full max-w-7 rounded-t-md transition-opacity"
                style={{
                  height: d.score === null ? 4 : `${Math.max(8, d.score)}%`,
                  background: scoreColor(d.score),
                  opacity: day && day !== d.key ? 0.4 : 1,
                  animationDelay: `${i * 35}ms`,
                }}
              />
              <span
                className={`text-[10px] tabular-nums ${d.key === picked.key ? "font-bold" : "text-muted-foreground"}`}
              >
                {d.key.slice(8)}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
          <strong className="text-foreground">
            {picked.key.slice(8)}/{picked.key.slice(5, 7)}
          </strong>
          {picked.score === null
            ? " · sem alimentos avaliados."
            : ` · nota ${picked.score} · ${picked.prefer} recomendados, ${picked.moderate} moderados, ${picked.avoid} a evitar${picked.avoided.length ? ` (${picked.avoided.join(", ")})` : ""}.`}
        </p>
      </section>

      <div
        role="tablist"
        aria-label="Conteúdo do plano"
        className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-muted/40 p-1"
      >
        {(
          [
            ["alimentos", "Alimentos"],
            ["cardapio", "Cardápio"],
            ["prato", `Meu prato${plate.length ? ` (${plate.length})` : ""}`],
            ["orientacoes", "Orientações"],
          ] as [View, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={`min-w-0 truncate rounded-lg px-1 py-2 text-xs font-bold transition ${view === key ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            style={view === key ? { boxShadow: `inset 0 -2px 0 ${accent}` } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "alimentos" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative w-full sm:w-auto sm:min-w-[240px] sm:flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Posso comer…? Busque qualquer alimento"
                aria-label="Buscar alimento no guia"
                className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-base sm:text-sm"
              />
            </label>
            {query.trim().length < 2 &&
              (["todos", "prefer", "moderate", "avoid"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={filter === v}
                  onClick={() => setFilter(v)}
                  className={`h-9 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${filter === v ? "border-transparent text-white" : "border-border bg-card text-muted-foreground"}`}
                  style={
                    filter === v
                      ? { background: v === "todos" ? "#475569" : verdictColors[v] }
                      : undefined
                  }
                >
                  {v === "todos" ? "Todos" : verdictLabels[v]}
                </button>
              ))}
          </div>
          {cards.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nenhum alimento encontrado.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map((c, i) => {
                const food = ingredientById.get(c.id)!;
                const color = c.verdict ? verdictColors[c.verdict] : "#64748b";
                return (
                  <li
                    key={`${guide.key}-${c.id}`}
                    className="nv-rise"
                    style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => setOpen(c.id)}
                      className="group flex h-full w-full items-center gap-3 rounded-2xl border border-border bg-card p-2.5 text-left transition hover:-translate-y-0.5 hover:shadow-card active:scale-[.98] motion-reduce:transform-none"
                      style={{ borderLeft: `4px solid ${color}` }}
                    >
                      <FoodThumb
                        text={food.name}
                        className="size-14 transition-transform duration-300 group-hover:rotate-3 group-hover:scale-110 motion-reduce:transform-none"
                      />
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-[13px]">{food.name}</strong>
                        <span className="block text-[11px] font-bold" style={{ color: ink(color) }}>
                          {c.verdict ? verdictLabels[c.verdict] : "Sem orientação específica"}
                        </span>
                        <span className="line-clamp-2 text-[11px] text-muted-foreground">
                          {c.why || `${nf(food.kcal ?? 0)} kcal por 100 g`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {view === "cardapio" && (
        <>
          <p className="text-xs text-muted-foreground">
            Exemplo de um dia. Ajuste as quantidades à sua fome, rotina e orientação profissional.
          </p>
          <ul className="grid gap-2 md:grid-cols-2">
            {guide.day.map((meal, i) => {
              const t = totalsOf(meal.items);
              return (
                <li
                  key={`${guide.key}-${meal.time}`}
                  className="nv-rise flex flex-col rounded-2xl border border-border bg-card p-3"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <p className="flex items-baseline justify-between gap-2">
                    <strong className="text-sm">{meal.name}</strong>
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {meal.time}
                    </span>
                  </p>
                  <ul className="mt-2 flex flex-1 flex-col gap-1.5">
                    {meal.items.map(([id, grams]) => (
                      <li key={id} className="flex items-center gap-2 text-xs">
                        <FoodThumb text={nameOf(id)} className="size-8" />
                        <span className="min-w-0 flex-1 truncate">{shortName(id)}</span>
                        <span className="tabular-nums text-muted-foreground">{grams} g</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] tabular-nums text-muted-foreground">
                    {nf(t.kcal)} kcal · {nf(t.protein)} g proteína · {nf(t.fiber)} g fibra
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPending({ title: meal.name, items: meal.items })}
                      className="h-9 flex-1 rounded-lg bg-primary text-xs font-bold text-primary-foreground transition hover:brightness-110 active:scale-[.98]"
                    >
                      Comi esta refeição
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlate(meal.items);
                        setView("prato");
                      }}
                      className="h-9 rounded-lg border border-border px-3 text-xs font-bold hover:bg-muted"
                    >
                      Ajustar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {view === "prato" && (
        <section className="grid gap-4 rounded-2xl border border-border bg-card p-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-[260px]">
            <div className="relative aspect-square rounded-full border-[10px] border-muted bg-background shadow-inner">
              {plate.map(([id], i) => {
                const a = (i / plate.length) * 2 * Math.PI - Math.PI / 2;
                const radius = plate.length === 1 ? 0 : 30;
                return (
                  <span
                    key={id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500"
                    style={{
                      left: `${50 + radius * Math.cos(a)}%`,
                      top: `${50 + radius * Math.sin(a)}%`,
                    }}
                  >
                    <span className="nv-rise block">
                      <FoodThumb text={nameOf(id)} className="size-14" />
                    </span>
                  </span>
                );
              })}
              {plate.length === 0 && (
                <UtensilsCrossed
                  className="absolute inset-0 m-auto text-muted-foreground"
                  size={40}
                />
              )}
            </div>
            <p className="mt-2 text-center text-sm font-bold tabular-nums" aria-live="polite">
              {nf(plateTotals.kcal)} kcal · {nf(plateTotals.protein)} g proteína
            </p>
            <p className="text-center text-[11px] text-muted-foreground">
              {nf(plateTotals.carbs)} g carboidrato · {nf(plateTotals.fiber)} g fibra
              {plateCheck.score !== null && (
                <>
                  {" "}
                  · nota{" "}
                  <strong style={{ color: ink(scoreColor(plateCheck.score)) }}>
                    {plateCheck.score}
                  </strong>
                </>
              )}
            </p>
          </div>
          <div className="min-w-0">
            {plate.length === 0 ? (
              <div className="grid h-full place-content-center gap-3 text-center">
                <p className="text-sm text-muted-foreground">
                  Seu prato está vazio. Toque num alimento e escolha "Pôr no prato".
                </p>
                <button
                  type="button"
                  onClick={() => setView("alimentos")}
                  className="mx-auto h-9 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground"
                >
                  Escolher alimentos
                </button>
              </div>
            ) : (
              <>
                <ul className="flex flex-col gap-1.5">
                  {plate.map(([id, grams]) => {
                    const v = verdictFor(guide, id);
                    const set = (g: number) =>
                      setPlate((p) =>
                        p.map(([x, old]) =>
                          x === id ? [x, Math.min(1000, Math.max(10, g))] : [x, old],
                        ),
                      );
                    return (
                      <li
                        key={id}
                        className="flex items-center gap-2 rounded-xl border border-border p-2"
                      >
                        <i
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: v ? verdictColors[v] : "#64748b" }}
                          title={v ? verdictLabels[v] : "Sem orientação"}
                        />
                        <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                          {shortName(id)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Menos ${shortName(id)}`}
                          onClick={() => set(grams - 10)}
                          className="grid size-8 place-items-center rounded-lg border border-border"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-12 text-center text-xs tabular-nums">{grams} g</span>
                        <button
                          type="button"
                          aria-label={`Mais ${shortName(id)}`}
                          onClick={() => set(grams + 10)}
                          className="grid size-8 place-items-center rounded-lg border border-border"
                        >
                          <Plus size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Tirar ${shortName(id)}`}
                          onClick={() => setPlate((p) => p.filter(([x]) => x !== id))}
                          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:text-rose-500"
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {plateCheck.avoided.length > 0 && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <Ban size={14} /> Para este plano, evite: {plateCheck.avoided.join(", ")}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setPending({ title: "Meu prato", items: plate, fromPlate: true })}
                  className="mt-3 h-11 w-full rounded-xl bg-primary text-sm font-bold text-primary-foreground transition hover:brightness-110 active:scale-[.98]"
                >
                  Registrar no diário
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {view === "orientacoes" && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <ol className="grid gap-2 sm:grid-cols-2">
            {guide.principles.map((p, i) => (
              <li
                key={p}
                className="nv-rise flex gap-3 rounded-xl border border-border p-3 text-sm leading-snug"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span
                  className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
                  style={{ background: accent }}
                >
                  {i + 1}
                </span>
                {p}
              </li>
            ))}
          </ol>
          <p className="mt-3 flex gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs leading-snug">
            <AlertTriangle size={16} className="shrink-0 text-rose-500" /> {guide.alert}
          </p>
          <a
            href={guide.source.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ExternalLink size={13} /> Fonte para consulta: {guide.source.label}
          </a>
        </section>
      )}

      <p className="text-[11px] leading-snug text-muted-foreground">
        <Sparkles size={12} className="mr-1 inline" />
        Conteúdo educativo. Não substitui consulta, diagnóstico nem plano alimentar individual.
      </p>

      {open && (
        <FoodSheet
          key={open}
          id={open}
          guide={guide}
          onClose={() => setOpen(null)}
          onPlate={(g) => {
            addToPlate(open, g);
            setOpen(null);
          }}
          onLog={(g) => {
            setPending({ title: shortName(open), items: [[open, g]] });
            setOpen(null);
          }}
        />
      )}
      {pending && (
        <LogSheet
          patientId={patientId}
          title={pending.title}
          items={pending.items}
          onClose={() => setPending(null)}
          onDone={() => {
            if (pending.fromPlate) setPlate([]);
            setPending(null);
            window.dispatchEvent(new Event("nv-intake-changed"));
            onLogged?.();
          }}
        />
      )}
    </div>
  );
}

function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[11600] grid !max-h-none place-items-end bg-slate-950/65 sm:place-items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="nv-sheet-up relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl border border-border bg-card p-4 pb-[max(env(safe-area-inset-bottom),1rem)] shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-muted hover:bg-muted/70"
        >
          <X size={16} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function FoodSheet({
  id,
  guide,
  onClose,
  onPlate,
  onLog,
}: {
  id: string;
  guide: DietGuide;
  onClose: () => void;
  onPlate: (grams: number) => void;
  onLog: (grams: number) => void;
}) {
  const food = ingredientById.get(id)!;
  const [grams, setGrams] = useState(100);
  const verdict = verdictFor(guide, id);
  const why = [...guide.foods.prefer, ...guide.foods.moderate, ...guide.foods.avoid].find(
    (x) => x.id === id,
  )?.why;
  const n = portionNutrition(food, grams);
  const swaps =
    verdict === "avoid"
      ? guide.foods.prefer.filter((x) => ingredientById.get(x.id)?.group === food.group).slice(0, 3)
      : [];
  return (
    <Sheet label={food.name} onClose={onClose}>
      <div className="flex items-center gap-3 pr-10">
        <FoodThumb text={food.name} className="nv-rise size-20" />
        <div className="min-w-0">
          <h3 className="font-display text-lg font-extrabold leading-tight">{food.name}</h3>
          <p
            className="text-xs font-bold"
            style={{ color: ink(verdict ? verdictColors[verdict] : "#64748b") }}
          >
            {verdict
              ? `${verdictLabels[verdict]} · ${guide.short}`
              : `Sem orientação específica para ${guide.short.toLowerCase()}`}
          </p>
          {why && <p className="text-xs text-muted-foreground">{why}</p>}
        </div>
      </div>
      {swaps.length > 0 && (
        <p className="mt-3 rounded-xl bg-emerald-500/10 p-2.5 text-xs">
          Troque por: <strong>{swaps.map((s) => shortName(s.id)).join(", ")}</strong>
        </p>
      )}
      <label className="mt-4 block text-xs font-bold">
        Porção: <span className="tabular-nums">{grams} g</span>
        <input
          type="range"
          min={10}
          max={400}
          step={10}
          value={grams}
          onChange={(e) => setGrams(Number(e.target.value))}
          className="mt-1 w-full accent-[var(--primary)]"
        />
      </label>
      <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
        {(
          [
            ["kcal", n.kcal, ""],
            ["Proteína", n.protein, "g"],
            ["Carbo", n.carbs, "g"],
            ["Fibra", n.fiber, "g"],
          ] as const
        ).map(([k, v, u]) => (
          <div key={k} className="rounded-xl border border-border py-2">
            <dd className="text-sm font-extrabold tabular-nums">
              {v === null ? "—" : `${nf(v)}${u}`}
            </dd>
            <dt className="text-[10px] text-muted-foreground">{k}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onPlate(grams)}
          className="h-11 rounded-xl border border-border text-sm font-bold hover:bg-muted"
        >
          Pôr no prato
        </button>
        <button
          type="button"
          onClick={() => onLog(grams)}
          className="h-11 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:brightness-110"
        >
          Comi agora
        </button>
      </div>
    </Sheet>
  );
}

function LogSheet({
  patientId,
  title,
  items,
  onClose,
  onDone,
}: {
  patientId: string;
  title: string;
  items: Item[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [meal, setMeal] = useState<MealType>(mealNow);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // O mesmo identificador em uma nova tentativa evita lançamento duplicado.
  const request = useRef(crypto.randomUUID());
  async function save() {
    setSaving(true);
    setError("");
    const r = await (supabase as any).rpc("care_log_unscheduled_intake", {
      p_patient_id: patientId,
      p_kind: meal,
      p_description: diaryText(items),
      p_amount_ml: null,
      p_request_id: request.current,
      p_consumed_at: null,
    });
    setSaving(false);
    if (r.error) {
      setError("Não foi possível salvar. Confira a conexão e tente de novo.");
      return;
    }
    toast.success("Registrado no diário", {
      description: "Metas, gráficos e histórico atualizados.",
    });
    onDone();
  }
  return (
    <Sheet label="Confirmar registro" onClose={onClose}>
      <h3 className="pr-10 font-display text-lg font-extrabold">Confirmar: {title}</h3>
      <ul className="mt-2 flex flex-col gap-1">
        {items.map(([id, grams]) => (
          <li key={id} className="flex justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{nameOf(id)}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{grams} g</span>
          </li>
        ))}
      </ul>
      <div role="group" aria-label="Tipo de refeição" className="mt-3 flex flex-wrap gap-1.5">
        {MEAL_TYPES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={meal === value}
            onClick={() => setMeal(value)}
            className={`h-9 rounded-full border px-3 text-xs font-bold ${meal === value ? "border-transparent bg-primary text-primary-foreground" : "border-border"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground disabled:opacity-60"
      >
        <Check size={16} /> {saving ? "Salvando…" : "Confirmar que comi agora"}
      </button>
    </Sheet>
  );
}
