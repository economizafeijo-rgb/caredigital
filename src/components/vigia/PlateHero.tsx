import { useMemo, useState, type ReactNode } from "react";
import { Target } from "lucide-react";
import { mergeItems, plateSlices, type PlateKey, type PlateSlice } from "@/lib/day-plate";
import { nextMealPlan } from "@/lib/next-meal";
import { objectiveLabel } from "@/lib/objective-nutrition";
import { CountText } from "./CountText";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { DayPlate } from "./DayPlate";
import { FoodPhoto } from "./FoodPhoto";
import { MACRO_COLORS } from "./MacroBreakdown";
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

/** Resumo do dia: o prato repartido pelos alimentos, as metas e de onde veio cada nutriente. */
export function PlateHero({ data, actions }: { data: DailyNutrition; actions: ReactNode }) {
  const { total, target, objective, loaded, entries } = data;
  const [key, setKey] = useState<PlateKey>("kcal");
  const [active, setActive] = useState<string | null>(null);
  const plan = nextMealPlan(entries);
  const m = KEYS.find((k) => k.key === key)!;
  const items = useMemo(() => mergeItems(entries), [entries]);
  const goal = target[key];
  const slices = useMemo(() => plateSlices(items, key, goal), [items, key, goal]);
  const value = total[key];
  const left = goal - value;
  const nameOf = (s: PlateSlice) =>
    s.id === "outros" ? `Outros ${s.items.length} alimentos` : s.items[0].name;
  const share = (s: PlateSlice) => Math.round((s.value / (value || 1)) * 100);
  const picked = slices.find((s) => s.id === active);
  const amount = (v: number) => `${n1(v)} ${m.unit}`;
  const missing =
    left >= 0 ? `Faltam ${amount(left)} para a meta` : `Passou ${amount(-left)} da meta`;

  return (
    <section
      aria-label="Prato do dia"
      className="grid min-w-0 items-center gap-x-6 gap-y-4 rounded-2xl border border-border bg-card p-4 shadow-card sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(17rem,1fr)_minmax(18rem,1.15fr)]"
    >
      <div className="mx-auto w-full max-w-[17rem]">
        <DayPlate
          slices={slices}
          active={active}
          onActive={setActive}
          label={`Prato do dia por ${m.label.toLowerCase()}: ${amount(value)} de ${amount(goal)}`}
          note={(s) => amount(s.value)}
          describe={(s) => `${nameOf(s)}: ${amount(s.value)}, ${share(s)}% do que você comeu`}
        />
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
            <b>{nameOf(picked)}</b>: {amount(picked.value)}, {share(picked)}% do total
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
        <div role="group" aria-label="Repartir o prato por" className="mt-3 grid gap-0.5">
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
                className={`-mx-2 grid min-h-9 grid-cols-[5.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 text-left text-[13px] transition-colors ${on ? "bg-muted" : "hover:bg-muted/50"}`}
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
        <div className="min-h-0 flex-1">
          <h3 className="text-sm font-bold">
            {key === "kcal" ? "De onde vieram as calorias" : `Fontes de ${m.label.toLowerCase()}`}
          </h3>
          {slices.length ? (
            <ul className="mt-1.5 grid sm:max-xl:grid-cols-2 sm:max-xl:gap-x-4">
              {slices.slice(0, 6).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onPointerEnter={(e) => e.pointerType === "mouse" && setActive(s.id)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
                    onClick={() => setActive(active === s.id ? null : s.id)}
                    className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors ${active === s.id ? "bg-muted" : ""}`}
                  >
                    {s.id === "outros" ? (
                      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-foreground/10 text-xs font-bold tabular-nums">
                        +{s.items.length}
                      </span>
                    ) : (
                      <FoodPhoto name={s.items[0].name} className="size-8" />
                    )}
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[13px] font-semibold">{nameOf(s)}</span>
                      <span className="block truncate text-[11.5px] tabular-nums text-muted-foreground">
                        {s.id === "outros"
                          ? s.items.map((i) => i.name).join(", ")
                          : `${n0(s.items[0].qty)} ${s.items[0].unit}`}
                      </span>
                    </span>
                    <span className="text-right leading-tight tabular-nums">
                      <b className="block text-[13px]">{amount(s.value)}</b>
                      <span className="text-[11.5px] text-muted-foreground">{share(s)}%</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              {entries.length
                ? `Nada do que você registrou hoje tem ${m.label.toLowerCase()}.`
                : "Registre a primeira refeição e ela aparece no prato, do tamanho do que somou para a sua meta."}
            </p>
          )}
        </div>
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
