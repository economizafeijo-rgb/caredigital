import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import {
  entryNutrients,
  foodMeals,
  mealSlices,
  mergeItems,
  type PlateKey,
  type PlateSlice,
} from "@/lib/day-plate";
import { mealDate, mealTime } from "@/lib/meals";
import { nextMealPlan } from "@/lib/next-meal";
import { objectiveLabel } from "@/lib/objective-nutrition";
import { CountText } from "./CountText";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { DayPlate } from "./DayPlate";
import { MACRO_COLORS } from "./MacroBreakdown";
import { MealList } from "./MealsToday";
import { NextUpClock } from "./NextUpClock";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 });

const KEYS: { key: PlateKey; label: string; unit: string; color: string }[] = [
  { key: "kcal", label: "Calorias", unit: "kcal", color: "#10b981" },
  { key: "protein", label: "Proteína", unit: "g", color: MACRO_COLORS.protein },
  { key: "carbs", label: "Carboidrato", unit: "g", color: MACRO_COLORS.carbs },
  { key: "fat", label: "Gordura", unit: "g", color: MACRO_COLORS.fat },
  { key: "fiber", label: "Fibras", unit: "g", color: "#0ea5a4" },
];

/** Resumo do dia: o prato de cada refeição, as metas e a lista do que foi comido, com data e hora. */
export function PlateHero({ data, actions }: { data: DailyNutrition; actions: ReactNode }) {
  const { total, target, objective, loaded, entries } = data;
  const [key, setKey] = useState<PlateKey>("kcal");
  const [active, setActive] = useState<string | null>(null);
  const plan = nextMealPlan(entries);
  const m = KEYS.find((k) => k.key === key)!;
  const goal = target[key];
  const value = total[key];
  const meals = useMemo(() => foodMeals(entries), [entries]);
  /** Refeição servida no prato: a escolhida ou, sem escolha, a última. */
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = meals.findIndex((x) => x.id === chosen);
  const at = pick >= 0 ? pick : meals.map((x) => !x.drinksOnly).lastIndexOf(true);
  const meal = meals[at] ?? meals.at(-1);
  const show = (id: string) => {
    setChosen(id);
    setActive(null);
  };
  const { slices, rest, mealValue } = useMemo(() => {
    const full = Math.max(goal, value, 1e-9);
    let from = 0;
    const spans = meals.map((x) => {
      const v = x.entries.reduce((a, e) => a + Math.max(0, entryNutrients(e)[key]), 0);
      const span = { id: x.id, v, from, to: from + v / full };
      from = span.to;
      return span;
    });
    const mine = spans.find((x) => x.id === meal?.id);
    return {
      slices: meal && mine ? mealSlices(mergeItems(meal.entries), key, mine.from, full) : [],
      rest: spans.filter((x) => x !== mine && x.v > 0),
      mealValue: mine?.v ?? 0,
    };
  }, [meals, meal, key, goal, value]);
  const left = goal - value;
  const nameOf = (s: PlateSlice) =>
    s.id === "outros" ? `Outros ${s.items.length} alimentos` : s.items[0].name;
  const share = (s: PlateSlice) => Math.round((s.value / (mealValue || 1)) * 100);
  const picked = slices.find((s) => s.id === active);
  const amount = (v: number) => `${n1(v)} ${m.unit}`;
  const missing =
    left >= 0 ? `Faltam ${amount(left)} para a meta` : `Passou ${amount(-left)} da meta`;

  return (
    <section
      aria-label="Refeições de hoje"
      data-fit-list=""
      className="grid min-w-0 items-center gap-x-6 gap-y-4 rounded-2xl border border-border bg-card p-4 shadow-card sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(17rem,1fr)_minmax(18rem,1.15fr)]"
    >
      <div className="nv-meal-plate mx-auto w-full max-w-[17rem]">
        <DayPlate
          slices={slices}
          active={active}
          onActive={setActive}
          rest={rest}
          label={`${meal ? `${meal.title}, ${mealDate(meal.at)} às ${mealTime(meal)}` : "Prato vazio"}: ${amount(mealValue)} de ${m.label.toLowerCase()}`}
          note={(s) => amount(s.value)}
          describe={(s) => `${nameOf(s)}: ${amount(s.value)}, ${share(s)}% desta refeição`}
        />
        {meal && (
          <div className="mt-1 flex items-center justify-between gap-1">
            <button
              type="button"
              aria-label="Refeição anterior"
              disabled={at <= 0}
              onClick={() => show(meals[at - 1].id)}
              className="grid size-10 shrink-0 place-items-center rounded-xl hover:bg-muted disabled:opacity-30"
            >
              <ChevronLeft size={18} />
            </button>
            <p className="min-w-0 text-center leading-tight" aria-live="polite">
              <b className="block truncate text-sm">{meal.title}</b>
              <span className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                {mealDate(meal.at)}, {mealTime(meal)}
              </span>
            </p>
            <button
              type="button"
              aria-label="Próxima refeição registrada"
              disabled={at < 0 || at >= meals.length - 1}
              onClick={() => show(meals[at + 1].id)}
              className="grid size-10 shrink-0 place-items-center rounded-xl hover:bg-muted disabled:opacity-30"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <p className="font-display text-4xl font-extrabold leading-none tracking-tight tabular-nums">
          {loaded ? <CountText>{n1(value)}</CountText> : "…"}
          <span className="ml-1.5 text-base font-semibold tracking-normal text-muted-foreground">
            de {amount(goal)}
          </span>
        </p>
        {picked ? (
          <p className="mt-1.5 truncate text-[13px]">
            <b>{nameOf(picked)}</b>: {amount(picked.value)}, {share(picked)}% desta refeição
          </p>
        ) : (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
            <span
              className={
                left < 0 && key !== "fiber" && key !== "protein"
                  ? "font-semibold text-foreground"
                  : ""
              }
            >
              {missing}
            </span>
            <span className="inline-flex items-center gap-1">
              <Target size={13} aria-hidden="true" /> {objectiveLabel(objective)}
            </span>
          </p>
        )}
        <div
          role="group"
          aria-label="Repartir o prato por"
          className="nv-meal-keys mt-3 grid gap-0.5"
        >
          {KEYS.map((k) => {
            const pct = target[k.key] ? (total[k.key] / target[k.key]) * 100 : 0;
            const on = k.key === key;
            return (
              <button
                key={k.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setKey(k.key);
                  setActive(null);
                }}
                className={`grid min-h-9 grid-cols-[5.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 text-left text-[13px] transition-colors ${on ? "bg-muted" : "hover:bg-muted/50"}`}
              >
                <span className={on ? "font-bold" : "font-medium text-muted-foreground"}>
                  {k.label}
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-foreground/10">
                  <i
                    className="block h-full rounded-full transition-[width] duration-700 ease-out"
                    style={{ width: `${Math.min(100, pct)}%`, background: k.color }}
                  />
                </span>
                <span className="min-w-[6.5rem] text-right tabular-nums">
                  <b>{n0(total[k.key])}</b>
                  <span className="text-muted-foreground">
                    {" "}
                    / {n0(target[k.key])} {k.unit}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 [&>*]:w-full [&_button]:w-full [&_button]:justify-center">
          {actions}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 self-stretch sm:col-span-2 xl:col-span-1">
        <MealList
          data={data}
          meals={meals}
          selected={meal?.id ?? null}
          onSelect={show}
          amount={(x) => amount(x.entries.reduce((a, e) => a + entryNutrients(e)[key], 0))}
        />
        <div className="nv-dark nv-flip rounded-xl bg-[#10242a] text-white">
          <NextUpClock
            alertKey="refeicao"
            title="Próxima refeição"
            color="#fdba74"
            target={plan?.at ?? null}
            from={plan?.from ?? null}
            detail={plan?.name}
            emptyText="Refeições do dia encerradas"
            compact
          />
        </div>
      </div>
    </section>
  );
}
