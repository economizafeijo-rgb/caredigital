/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import {
  adherence,
  dietGuides,
  guideByKey,
  suggestedGuides,
  verdictColors,
  verdictFor,
  verdictLabels,
  type DailyGoal,
  type DietGuide,
  type GuideKey,
  type GuideMeal,
} from "@/lib/diet-guides";
import { foodPhoto } from "@/lib/food-photo";
import { shortFood } from "@/lib/day-plate";
import { sumNutrients, nutrientsFor } from "@/lib/food-parser";
import { ingredientById } from "@/lib/nutrition-catalog";
import { sodiumPer100, sugarPer100 } from "@/lib/nutrition-risk";
import { CountText } from "./CountText";
import { useDailyNutrition, type DailyNutrition } from "./DailyNutritionPanel";
import { FoodPhoto } from "./FoodPhoto";

const HISTORY_DAYS = 14;
type Entries = DailyNutrition["entries"];
const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");
const nameOf = (id: string) => shortFood(ingredientById.get(id)?.name ?? id);
const scoreColor = (s: number | null) =>
  s === null ? "#64748b" : s >= 70 ? "#10b981" : s >= 45 ? "#f59e0b" : "#f43f5e";
const dayLabel = (key: string, today: string) =>
  key === today ? "Hoje" : `${key.slice(8)}/${key.slice(5, 7)}`;

/** Foto que representa cada plano: um alimento que ele prioriza, sem repetir entre planos. */
const COVER = (() => {
  const used = new Set<string>();
  return new Map(
    dietGuides.map((g) => {
      const names = g.foods.prefer.map((f) => ingredientById.get(f.id)?.name ?? f.id);
      const name = names.find((n) => foodPhoto(n) && !used.has(foodPhoto(n)!)) ?? names[0]!;
      used.add(foodPhoto(name) ?? name);
      return [g.key, name] as const;
    }),
  );
})();

/** Valor do dia para cada meta, calculado do diário. */
function measure(goal: DailyGoal, entries: Entries, target: DailyNutrition["target"]) {
  const direct = goal.metric;
  let value = 0;
  if (direct === "meals")
    value = entries.filter((e) => e.entryType !== "beverage" && e.foods.length).length;
  else
    for (const e of entries) {
      if (direct === "sodium" || direct === "sugar") {
        const table = direct === "sodium" ? sodiumPer100 : sugarPer100;
        for (const f of e.foods) value += ((table[f.id] ?? 0) * f.grams) / 100;
      } else value += e.direct?.[direct] ?? e.foods.reduce((a, f) => a + f.nutrients[direct], 0);
    }
  const limit =
    goal.value ?? (direct === "kcal" ? target.kcal : direct === "protein" ? target.protein : 0);
  return { value, limit };
}
const unitOf = (m: DailyGoal["metric"]) =>
  m === "kcal" ? "kcal" : m === "sodium" ? "mg" : m === "meals" ? "" : "g";

/** Plano alimentar escolhido (ou sugerido pelo cadastro) e quanto o diário o seguiu. */
export function useDietPlan(patientId: string, ownerId: string, revision: number) {
  const data = useDailyNutrition(patientId, ownerId, revision, HISTORY_DAYS);
  const storageKey = `nv-diet-guide:${patientId}`;
  const [conditions, setConditions] = useState<string[]>([]);
  const [chosen, setChosen] = useState<GuideKey | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(storageKey) as GuideKey | null;
    return saved && guideByKey.has(saved) ? saved : null;
  });
  useEffect(() => {
    let alive = true;
    void (supabase as any)
      .from("care_patients")
      .select("health_conditions")
      .eq("id", patientId)
      .maybeSingle()
      .then((r: any) => {
        if (alive && Array.isArray(r.data?.health_conditions))
          setConditions(r.data.health_conditions);
      });
    return () => {
      alive = false;
    };
  }, [patientId]);
  const suggested = useMemo(
    () => suggestedGuides(data.objective, conditions),
    [data.objective, conditions],
  );
  const guide = guideByKey.get(chosen ?? suggested[0] ?? "emagrecimento")!;
  const history = useMemo(() => {
    const today = Date.parse(acreDateKey() + "T12:00:00-05:00");
    return Array.from({ length: HISTORY_DAYS }, (_, i) => {
      const key = acreDateKey(today - (HISTORY_DAYS - 1 - i) * 86_400_000);
      const entries = data.entries.filter((e) => acreDateKey(e.at) === key);
      const foods = entries.flatMap((e) =>
        e.foods.map((f) => ({ id: f.id, name: shortFood(f.name), grams: f.grams })),
      );
      return { key, entries, foods, ...adherence(guide, foods) };
    });
  }, [data.entries, guide]);
  return {
    guide,
    suggested,
    conditions,
    history,
    target: data.target,
    choose: (key: GuideKey) => {
      setChosen(key);
      window.localStorage.setItem(storageKey, key);
    },
  };
}
export type DietPlanState = ReturnType<typeof useDietPlan>;

/** Escolha do plano: vale para todas as abas da área. */
export function PlanPicker({
  plan,
  onPreferences,
}: {
  plan: DietPlanState;
  onPreferences: () => void;
}) {
  const { guide, suggested, choose } = plan;
  const order = [...dietGuides].sort(
    (a, b) => Number(suggested.includes(b.key)) - Number(suggested.includes(a.key)),
  );
  // O plano escolhido fica sempre à vista, sem mexer na rolagem da página.
  const rail = useRef<HTMLDivElement>(null);
  const place = suggested.join();
  useEffect(() => {
    const box = rail.current;
    const chip = box?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!box || !chip) return;
    const at = chip.getBoundingClientRect().left - box.getBoundingClientRect().left;
    box.scrollTo?.({
      left: box.scrollLeft + at - (box.clientWidth - chip.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [guide.key, place]);
  return (
    <div data-nofold className="flex min-w-0 items-center gap-2">
      <div
        ref={rail}
        role="radiogroup"
        aria-label="Plano alimentar"
        className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto py-0.5 [scrollbar-width:none]"
      >
        {order.map((g) => {
          const on = g.key === guide.key;
          return (
            <button
              key={g.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(g.key)}
              className="nv-plan-chip group"
              style={{ ["--c" as string]: g.color }}
            >
              <span className="relative size-9 shrink-0 overflow-hidden rounded-full">
                <FoodPhoto
                  name={COVER.get(g.key)!}
                  className="size-full !rounded-full transition-transform duration-500 group-hover:scale-110 motion-reduce:transform-none"
                />
                {on && (
                  <span className="nv-swap-in absolute inset-0 grid place-items-center bg-black/50 text-white">
                    <Check size={17} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </span>
              <span className="min-w-0 text-left leading-tight">
                <span className="block whitespace-nowrap text-[13px] font-bold">{g.short}</span>
                {suggested.includes(g.key) && (
                  <span className="block whitespace-nowrap text-[11px] text-muted-foreground">
                    Para o seu cadastro
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label="Objetivo e preferências"
        title="Objetivo e preferências"
        onClick={onPreferences}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[13px] font-semibold hover:bg-muted"
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        <span className="hidden xl:inline">Preferências</span>
      </button>
    </div>
  );
}

function ScoreRing({ score }: { score: number | null }) {
  const c = 2 * Math.PI * 46;
  return (
    <div
      className="relative size-28 shrink-0"
      role="img"
      aria-label={score === null ? "Dia sem alimentos avaliados" : `Aderência: ${score} de 100`}
    >
      <svg viewBox="0 0 112 112" className="size-full -rotate-90">
        <circle cx="56" cy="56" r="46" fill="none" strokeWidth="9" className="stroke-muted" />
        <circle
          cx="56"
          cy="56"
          r="46"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          stroke={scoreColor(score)}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (score ?? 0) / 100)}
          className="transition-[stroke-dashoffset,stroke] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute inset-0 grid place-content-center text-center leading-none">
        <strong className="font-display text-3xl font-extrabold tabular-nums">
          <CountText>{String(score ?? "–")}</CountText>
        </strong>
        <span className="mt-1 text-[11px] text-muted-foreground">de 100</span>
      </span>
    </div>
  );
}

/** Meu plano: nota, metas e, dia a dia, o que foi comido e como cada alimento conta. */
export function PlanOverview({
  plan,
  onFood,
}: {
  plan: DietPlanState;
  onFood: (id: string) => void;
}) {
  const { guide, history, conditions, target } = plan;
  const [day, setDay] = useState<string | null>(null);
  const today = history[history.length - 1]!;
  const picked = history.find((d) => d.key === day) ?? today;
  const scored = history.filter((d) => d.score !== null);
  const average = scored.length
    ? Math.round(scored.reduce((a, d) => a + d.score!, 0) / scored.length)
    : null;
  const caution = conditions.filter((c) =>
    ["Doença renal", "Gestante ou amamentando", "Doença no fígado", "Alergia alimentar"].includes(
      c,
    ),
  );
  const foods = [...new Map(picked.foods.map((f) => [f.id, f])).values()].map((f) => ({
    ...f,
    grams: picked.foods.filter((x) => x.id === f.id).reduce((a, x) => a + x.grams, 0),
    verdict: verdictFor(guide, f.id),
  }));
  return (
    <div className="grid min-w-0 gap-3">
      {caution.length > 0 && (
        <p
          role="alert"
          className="flex gap-2 rounded-xl bg-amber-500/12 p-3 text-[13px] leading-snug"
        >
          <AlertTriangle size={16} aria-hidden="true" className="shrink-0 text-amber-500" />
          Seu cadastro informa {caution.join(", ").toLowerCase()}. Este guia geral não considera
          essa condição: confirme as escolhas com nutricionista ou médico.
        </p>
      )}
      <div data-nofold className="grid min-w-0 gap-3 lg:grid-cols-2">
        <section
          key={guide.key}
          aria-label={guide.name}
          className="nv-fade-in grid min-w-0 content-start gap-4 rounded-2xl border border-border bg-card p-4"
        >
          <div className="flex min-w-0 items-center gap-4">
            <ScoreRing score={picked.score} />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-extrabold leading-tight">{guide.name}</h2>
              <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                {guide.headline}
              </p>
            </div>
          </div>
          <ul className="grid min-w-0 gap-2.5">
            {guide.goals.map((goal) => {
              const { value, limit } = measure(goal, picked.entries, target);
              const over = goal.kind === "max" && value > limit;
              const done = goal.kind === "min" && value >= limit;
              return (
                <li key={goal.label}>
                  <p className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="font-semibold">{goal.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      <b className="text-foreground">{nf(value)}</b>{" "}
                      {goal.kind === "max" ? "de até" : "de"} {nf(limit)} {unitOf(goal.metric)}
                    </span>
                  </p>
                  <span className="mt-1 block h-2 overflow-hidden rounded-full bg-foreground/10">
                    <i
                      className="block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
                      style={{
                        width: `${limit ? Math.min(100, (value / limit) * 100) : 0}%`,
                        background: over ? "#f43f5e" : done ? "#10b981" : guide.color,
                      }}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section
          aria-label="Dia a dia do plano"
          className="grid min-w-0 content-start gap-3 rounded-2xl border border-border bg-card p-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold">Últimos 14 dias</h3>
            <p className="text-[13px] tabular-nums text-muted-foreground">
              {average === null ? "Sem registros avaliados" : `Média ${average} de 100`}
            </p>
          </div>
          <div className="flex h-24 items-stretch gap-1" role="group" aria-label="Escolher o dia">
            {history.map((d) => (
              <button
                key={d.key}
                type="button"
                aria-pressed={d.key === picked.key}
                aria-label={`${dayLabel(d.key, today.key)}: ${d.score === null ? "sem registro" : `${d.score} de 100`}`}
                onClick={() => setDay(d.key)}
                className="nv-plan-day"
              >
                <span className="flex min-h-0 w-full flex-1 items-end justify-center">
                  <i
                    style={{
                      height: d.score === null ? 3 : `${Math.max(8, d.score)}%`,
                      background: scoreColor(d.score),
                    }}
                  />
                </span>
                <span className="text-[11px] tabular-nums">{d.key.slice(8)}</span>
              </button>
            ))}
          </div>
          <div aria-live="polite" className="min-w-0">
            <p className="text-[13px]">
              <b>{dayLabel(picked.key, today.key)}</b>{" "}
              <span className="text-muted-foreground">
                {foods.length
                  ? `${picked.prefer} para priorizar, ${picked.moderate} com moderação, ${picked.avoid} a evitar`
                  : "sem alimentos registrados"}
              </span>
            </p>
            {foods.length > 0 && (
              <ul
                key={picked.key}
                className="nv-fade-in mt-2 grid max-h-44 min-w-0 gap-1 overflow-y-auto overscroll-contain sm:grid-cols-2"
              >
                {foods.map((f) => (
                  <li key={f.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onFood(f.id)}
                      className="flex w-full items-center gap-2 rounded-xl p-1 text-left transition-colors hover:bg-muted"
                    >
                      <FoodPhoto name={f.name} className="size-9" />
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate text-[13px] font-semibold">{f.name}</span>
                        <span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                          <i
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: f.verdict ? verdictColors[f.verdict] : "#64748b" }}
                          />
                          {nf(f.grams)} g, {f.verdict ? verdictLabels[f.verdict] : "neutro"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section
        aria-label="Orientações do plano"
        className="min-w-0 rounded-2xl border border-border bg-card p-4"
      >
        <h3 className="text-sm font-bold">Orientações do plano</h3>
        <ul className="mt-2 grid gap-x-6 gap-y-2 text-[13px] leading-snug md:grid-cols-2">
          {guide.principles.map((p) => (
            <li key={p} className="flex gap-2">
              <Check
                size={16}
                aria-hidden="true"
                className="shrink-0 text-emerald-600 dark:text-emerald-400"
              />
              {p}
            </li>
          ))}
        </ul>
        <p className="mt-3 flex gap-2 rounded-xl bg-rose-500/10 p-3 text-[13px] leading-snug">
          <AlertTriangle size={16} aria-hidden="true" className="shrink-0 text-rose-500" />
          {guide.alert}
        </p>
        <p className="mt-3 text-[12px] leading-snug text-muted-foreground">
          Conteúdo educativo, não substitui consulta nem plano individual. Açúcar e sódio contam só
          os alimentos com esse dado na tabela.{" "}
          <a
            href={guide.source.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            {guide.source.label} <ExternalLink size={12} aria-hidden="true" />
          </a>
        </p>
      </section>
    </div>
  );
}

/** Um dia de exemplo do plano: registrar como está ou levar ao prato para ajustar. */
export function PlanDay({
  guide,
  busy,
  onEat,
  onAdjust,
  onFood,
}: {
  guide: DietGuide;
  busy: boolean;
  onEat: (meal: GuideMeal) => void;
  onAdjust: (meal: GuideMeal) => void;
  onFood: (id: string) => void;
}) {
  return (
    <ul key={guide.key} className="nv-fade-in grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {guide.day.map((meal) => {
        const t = sumNutrients(
          meal.items.flatMap(([id, grams]) => {
            const food = ingredientById.get(id);
            return food ? [nutrientsFor(food, grams)] : [];
          }),
        );
        return (
          <li
            key={meal.time}
            className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-3.5"
          >
            <p className="flex items-baseline justify-between gap-2">
              <strong className="truncate text-sm">{meal.name}</strong>
              <span className="text-[13px] tabular-nums text-muted-foreground">
                {meal.time}, {nf(t.kcal)} kcal
              </span>
            </p>
            <ul className="mt-2 grid flex-1 content-start">
              {meal.items.map(([id, grams]) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onFood(id)}
                    className="-mx-1.5 flex w-[calc(100%+.75rem)] items-center gap-2.5 rounded-xl p-1.5 text-left text-[13px] transition-colors hover:bg-muted"
                  >
                    <FoodPhoto name={ingredientById.get(id)?.name ?? id} className="size-9" />
                    <span className="min-w-0 flex-1 truncate font-medium">{nameOf(id)}</span>
                    <span className="tabular-nums text-muted-foreground">{grams} g</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onEat(meal)}
                className="h-10 flex-1 rounded-xl bg-primary text-[13px] font-bold text-primary-foreground transition-transform hover:brightness-110 active:scale-[.98] disabled:opacity-60"
              >
                Comi esta refeição
              </button>
              <button
                type="button"
                onClick={() => onAdjust(meal)}
                className="h-10 rounded-xl bg-muted px-3.5 text-[13px] font-semibold transition-transform active:scale-[.98]"
              >
                Ajustar
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
