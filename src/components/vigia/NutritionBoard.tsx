import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { reminderClock } from "@/lib/care-reminders";
import { entryNutrients, foodMeals, mergeItems } from "@/lib/day-plate";
import { sumNutrients } from "@/lib/food-parser";
import { mealDate, mealTime } from "@/lib/meals";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { FoodPhoto } from "./FoodPhoto";
import { MACRO_COLORS } from "./MacroBreakdown";
import { NutrientPanel } from "./NutrientPanel";
import { NutritionDayChart } from "./NutritionDayChart";
import { NutritionGuardPanel, NutritionHabitsCard } from "./NutritionGuard";
import { PillTabs } from "./PillTabs";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 });

const VIEWS = [
  { value: "nutrientes", label: "Todos os nutrientes" },
  { value: "limites", label: "Limites do dia" },
  { value: "horas", label: "Ao longo do dia" },
  { value: "refeicoes", label: "Por refeição" },
  { value: "habitos", label: "Hábitos" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Aba Nutrição: uma visão por vez, escolhida no topo. */
export function NutritionBoard({
  data,
  patientId,
  ownerId,
  revision,
}: {
  data: DailyNutrition;
  patientId: string;
  ownerId: string;
  revision: number;
}) {
  const [view, setView] = useState<View>("nutrientes");
  const nav = (
    <div className="-mx-1 flex min-w-0 overflow-x-auto px-1 [scrollbar-width:none]">
      <PillTabs
        value={view}
        options={VIEWS}
        onChange={setView}
        label="O que ver da nutrição"
        className="!max-w-none [&_button]:!h-9 [&_button]:!px-3.5 [&_button]:!text-[13px]"
      />
    </div>
  );
  return (
    <div className="grid min-w-0 content-start gap-3">
      {view !== "nutrientes" && nav}
      <div key={view} className="nv-fade-in min-w-0">
        {view === "nutrientes" && (
          <NutrientPanel
            nav={nav}
            data={data}
            patientId={patientId}
            ownerId={ownerId}
            revision={revision}
          />
        )}
        {view === "limites" && <NutritionGuardPanel data={data} />}
        {view === "horas" && <NutritionDayChart data={data} />}
        {view === "refeicoes" && <MealBars data={data} />}
        {view === "habitos" && (
          <NutritionHabitsCard patientId={patientId} ownerId={ownerId} revision={revision} />
        )}
      </div>
    </div>
  );
}

const MACROS = [
  { key: "protein", label: "Proteína", color: MACRO_COLORS.protein, kcal: 4 },
  { key: "carbs", label: "Carboidrato", color: MACRO_COLORS.carbs, kcal: 4 },
  { key: "fat", label: "Gordura", color: MACRO_COLORS.fat, kcal: 9 },
] as const;

/** Quanto cada refeição somou: barras na mesma escala, abertas por alimento ao tocar. */
function MealBars({ data }: { data: DailyNutrition }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = foodMeals(data.entries).map((meal) => ({
    meal,
    n: sumNutrients(meal.entries.map(entryNutrients)),
    items: mergeItems(meal.entries).sort((a, b) => b.n.kcal - a.n.kcal),
  }));
  const max = Math.max(1, ...rows.map((r) => r.n.kcal));
  if (!rows.length)
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Registre uma refeição para comparar quanto cada uma somou.
      </p>
    );
  return (
    <section
      aria-label="Contribuição de cada refeição"
      className="min-w-0 rounded-2xl border border-border bg-card p-4"
    >
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-bold">Quanto cada refeição somou</h3>
        <ul className="flex flex-wrap gap-x-4 text-[13px] text-muted-foreground">
          {MACROS.map((m) => (
            <li key={m.key} className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-full" style={{ background: m.color }} />
              {m.label}
            </li>
          ))}
        </ul>
      </header>
      <ul className="divide-y divide-border/70">
        {rows.map((r, i) => {
          const on = open === i;
          const kcal = MACROS.reduce((a, m) => a + r.n[m.key] * m.kcal, 0) || 1;
          return (
            <li key={i}>
              <button
                type="button"
                aria-expanded={on}
                onClick={() => setOpen(on ? null : i)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-left"
              >
                <FoodPhoto name={r.items[0].name} className="size-12" />
                <span className="min-w-0">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-bold">{r.meal.title}</span>
                    <span className="shrink-0 text-sm tabular-nums">
                      <b>{n0(r.n.kcal)} kcal</b>
                      <span className="ml-2 text-muted-foreground">
                        {Math.round((r.n.kcal / (data.total.kcal || 1)) * 100)}%
                      </span>
                    </span>
                  </span>
                  <span className="block text-[13px] tabular-nums text-muted-foreground">
                    {mealDate(r.meal.at)}, {mealTime(r.meal)}
                  </span>
                  <span
                    className="mt-1.5 flex h-3 gap-0.5 transition-[width] duration-700 ease-out"
                    style={{ width: `${Math.max(1.5, (r.n.kcal / max) * 100)}%` }}
                  >
                    {MACROS.map((m) => (
                      <i
                        key={m.key}
                        title={`${m.label}: ${n1(r.n[m.key])} g`}
                        className="h-full first:rounded-l last:rounded-r"
                        style={{
                          flex: `${Math.max(0.001, (r.n[m.key] * m.kcal) / kcal)} 0 0`,
                          background: m.color,
                        }}
                      />
                    ))}
                  </span>
                </span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`text-muted-foreground transition-transform ${on ? "rotate-180" : ""}`}
                />
              </button>
              {on && (
                <div className="nv-fade-in pb-3 sm:pl-[3.75rem]">
                  <p className="text-[13px] tabular-nums text-muted-foreground">
                    {MACROS.map((m) => `${m.label} ${n1(r.n[m.key])} g`).join(" · ")}
                  </p>
                  <ul className="mt-1.5 grid gap-x-6 md:grid-cols-2">
                    {r.items.map((f, j) => (
                      <li key={j} className="flex items-center gap-2.5 py-1 text-[13px]">
                        <FoodPhoto name={f.name} className="size-9" />
                        <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {f.qty > 0 && `${n0(f.qty)} ${f.unit}`}
                        </span>
                        <b className="w-16 text-right tabular-nums">{n0(f.n.kcal)} kcal</b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
