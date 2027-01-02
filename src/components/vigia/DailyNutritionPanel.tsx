import { mealDrinkLinks, type DrinkLink } from "@/lib/meal-drink-copy";
import { ink } from "@/lib/ink";
import { useEffect, useMemo, useState } from "react";
import { Beef, Droplet, Flame, Sparkles, Target, UtensilsCrossed, Wheat } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import {
  foodMicros,
  goalAdvice,
  goalTargets,
  parseFoodText,
  sumNutrients,
  type Nutrients,
  type ParsedFood,
  measureUnit,
} from "@/lib/food-parser";
import { ageFromBirth } from "@/lib/health-limits";
import { planMacroTargets, type PlanTargets } from "@/lib/weight-plan";
import { objectiveLabel } from "@/lib/objective-nutrition";
import { beverageNutrients } from "@/lib/beverage-nutrients";
import { isBeverageKind } from "@/lib/care-intake-categories";
import { ingredientById } from "@/lib/nutrition-catalog";
import { MACRO_COLORS } from "./MacroBreakdown";

type Entry = {
  at: string;
  source: string;
  text: string;
  foods: ParsedFood[];
  direct?: Nutrients;
  /** Porção da biblioteca: id e quantidade, usados no cálculo de sódio e açúcar. */
  foodId?: string;
  grams?: number;
  foodName?: string;
  entryType?: "meal" | "beverage" | "food";
  entryId?: string;
  amountMl?: number;
  /** Tipo de refeição escolhido no registro (almoço, lanche…). */
  kind?: string;
  /** Água: fica na tabela da hidratação. */
  water?: boolean;
  /** Cópias, na hidratação, dos líquidos escritos nesta refeição. */
  copies?: DrinkLink[];
};
export type DailyNutrition = {
  total: Nutrients;
  entries: Entry[];
  /** Água do dia, à parte: não tem nutrientes, mas acompanha as refeições. */
  waters: Entry[];
  target: ReturnType<typeof goalTargets>;
  objective: string | null;
  loaded: boolean;
  patientId: string;
  refresh: () => void;
};

/** Soma automática do que o paciente registrou hoje: refeições, bebidas e porções da biblioteca. */
export function useDailyNutrition(
  patientId: string,
  ownerId: string,
  revision = 0,
  days = 1,
): DailyNutrition {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [waters, setWaters] = useState<Entry[]>([]);
  const [prefs, setPrefs] = useState<{
    objective: string | null;
    weight: number | null;
    kcal: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
  }>({ objective: null, weight: null, kcal: null, protein: null, carbs: null, fat: null });
  const [loaded, setLoaded] = useState(false);
  const [plan, setPlan] = useState<PlanTargets | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const bump = () => setReload((value) => value + 1);
    window.addEventListener("nv-intake-changed", bump);
    return () => window.removeEventListener("nv-intake-changed", bump);
  }, []);
  useEffect(() => {
    let active = true;
    const db = supabase as any;
    const from = new Date(
      Date.parse(acreDateKey() + "T00:00:00-05:00") - (days - 1) * 86_400_000,
    ).toISOString();
    void Promise.all([
      db
        .from("care_activity_log")
        .select("id,happened_at,details,event_type,source")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .eq("category", "refeicao")
        .in("event_type", ["confirmed", "logged"])
        .gte("happened_at", from)
        .order("happened_at")
        .limit(60 * days),
      db
        .from("care_client_beverages")
        .select("id,name,kind,amount_ml,consumed_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("consumed_at", from)
        .limit(60 * days),
      db
        .from("care_food_consumptions")
        .select("id,food_id,grams,kcal,protein_g,carbs_g,fat_g,fiber_g,recorded_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("recorded_at", from)
        .limit(100 * days),
      db
        .from("care_nutrition_preferences")
        .select("objective,weight_kg,target_kcal,target_protein_g,target_carbs_g,target_fat_g")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .maybeSingle(),
      db
        .from("care_patients")
        .select("birth_date,sex,height_cm,weight_kg,activity_level,care_goal,health_conditions")
        .eq("id", patientId)
        .maybeSingle(),
      db
        .from("care_hydration")
        .select("id,amount_ml,recorded_at")
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte("recorded_at", from)
        .limit(60 * days),
    ]).then(
      ([meals, drinks, portions, pref, prof, water]: any[]) => {
        if (!active) return;
        const pd = prof?.data;
        setPlan(
          pd && (pd.care_goal === "emagrecimento" || pref.data?.objective === "emagrecimento")
            ? planMacroTargets({
                weightKg: Number(pd.weight_kg) || null,
                heightCm: Number(pd.height_cm) || null,
                age: ageFromBirth(pd.birth_date),
                sex: pd.sex,
                activity: pd.activity_level,
                conditions: pd.health_conditions,
              })
            : null,
        );
        const list: Entry[] = [];
        for (const row of meals.data ?? []) {
          // Versões antigas (editadas/excluídas) e registros da biblioteca (já listados como porções) não entram.
          if (row.details?.superseded || row.source === "client_nutrition_library") continue;
          const text = String(row.details?.description || row.details?.title || "");
          list.push({
            at: row.happened_at,
            source: row.event_type === "logged" ? "Refeição registrada" : "Refeição confirmada",
            text,
            foods: parseFoodText(text),
            // Só registros avulsos podem ser editados/excluídos aqui; cuidados da agenda se ajustam na agenda.
            entryType: row.event_type === "logged" ? "meal" : undefined,
            entryId: row.event_type === "logged" ? row.id : undefined,
            kind: row.details?.kind,
          });
        }
        // O suco escrito na refeição também vai para a hidratação: aqui ele conta uma vez só.
        const copies = mealDrinkLinks(
          list,
          (drinks.data ?? []).map((r: any) => ({
            id: r.id,
            at: r.consumed_at,
            name: String(r.name ?? ""),
            ml: Number(r.amount_ml),
          })),
        );
        for (const link of copies.values()) (list[link.meal].copies ??= []).push(link);
        setWaters(
          (water?.data ?? []).map((row: any) => ({
            at: row.recorded_at,
            source: "Bebida",
            text: `Água · ${row.amount_ml} ml`,
            foods: [],
            entryType: "beverage" as const,
            entryId: row.id,
            amountMl: Number(row.amount_ml),
            kind: "agua",
            water: true,
          })),
        );
        for (const row of drinks.data ?? []) {
          if (copies.has(row.id)) continue;
          const text = String(row.name || row.kind || "");
          const ml = Number(row.amount_ml);
          const named = parseFoodText(text, ml);
          // Mesma regra do painel ao vivo e do histórico: sem alimento reconhecido, usa a estimativa do tipo de bebida.
          const byKind =
            !named.length && isBeverageKind(String(row.kind)) && ml > 0
              ? beverageNutrients(row.kind, ml)
              : null;
          list.push({
            at: row.consumed_at,
            source: "Bebida",
            text: `${text} · ${row.amount_ml} ml`,
            foods: named,
            direct: byKind
              ? {
                  kcal: byKind.kcal,
                  protein: byKind.protein,
                  carbs: byKind.carbs,
                  fat: byKind.fat,
                  fiber: 0,
                  vitC: 0,
                  vitA: 0,
                  calcium: 0,
                  iron: 0,
                  potassium: 0,
                }
              : undefined,
            entryType: "beverage",
            entryId: row.id,
            amountMl: ml,
            kind: row.kind,
          });
        }
        for (const row of portions.data ?? []) {
          // Vitaminas e minerais da porção vêm da tabela do alimento (a linha salva só guarda os macros).
          const micro = foodMicros[row.food_id] ?? [0, 0, 0, 0, 0];
          const factor = Number(row.grams) / 100;
          list.push({
            foodId: row.food_id,
            grams: Number(row.grams),
            foodName: ingredientById.get(row.food_id)?.name,
            at: row.recorded_at,
            source: "Biblioteca alimentar",
            text: `${row.food_id.replace(/_/g, " ")} · Porção: ${Number(row.grams)} ${measureUnit(row.food_id)}`,
            foods: [],
            entryType: "food",
            entryId: row.id,
            direct: {
              kcal: Number(row.kcal),
              protein: Number(row.protein_g),
              carbs: Number(row.carbs_g),
              fat: Number(row.fat_g),
              fiber: Number(row.fiber_g),
              vitC: micro[0] * factor,
              vitA: micro[1] * factor,
              calcium: micro[2] * factor,
              iron: micro[3] * factor,
              potassium: micro[4] * factor,
            },
          });
        }
        // Tudo o que foi registrado no dia conta, inclusive depois das 22h.
        list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
        setEntries(list);
        const p = pref.data ?? {};
        const num = (v: unknown) =>
          Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null;
        setPrefs({
          objective: p.objective ?? null,
          weight: num(p.weight_kg),
          kcal: num(p.target_kcal),
          protein: num(p.target_protein_g),
          carbs: num(p.target_carbs_g),
          fat: num(p.target_fat_g),
        });
        setLoaded(true);
      },
      () => {
        if (active) setLoaded(true);
      },
    );
    return () => {
      active = false;
    };
  }, [patientId, ownerId, revision, reload, days]);
  return useMemo(() => {
    const total = sumNutrients(
      entries.flatMap((entry) =>
        entry.direct ? [entry.direct] : entry.foods.map((food) => food.nutrients),
      ),
    );
    const base = plan ?? goalTargets(prefs.objective, prefs.weight);
    const target = {
      ...base,
      kcal: prefs.kcal ?? base.kcal,
      protein: prefs.protein ?? base.protein,
      carbs: prefs.carbs ?? base.carbs,
      fat: prefs.fat ?? base.fat,
    };
    return {
      total,
      entries,
      waters,
      target,
      objective: prefs.objective,
      loaded,
      patientId,
      refresh: () => window.dispatchEvent(new Event("nv-intake-changed")),
    };
  }, [entries, waters, prefs, plan, loaded]);
}

function Ring({
  value,
  target,
  label,
  unit,
  color,
  icon: Icon,
}: {
  value: number;
  target: number;
  label: string;
  unit: string;
  color: string;
  icon: typeof Flame;
}) {
  const pct = target > 0 ? Math.min(1, value / target) : 0;
  const r = 34,
    c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <div className="relative size-[84px]">
        <svg viewBox="0 0 84 84" className="-rotate-90" aria-hidden="true">
          <circle cx="42" cy="42" r={r} fill="none" strokeWidth="9" className="stroke-muted" />
          <circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            strokeWidth="9"
            stroke={color}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            style={{ transition: "stroke-dashoffset .6s ease" }}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center">
          <Icon size={22} style={{ color: ink(color) }} />
        </span>
      </div>
      <strong className="text-base tabular-nums">
        {Math.round(value).toLocaleString("pt-BR")}
        <span className="text-xs font-semibold text-muted-foreground">
          /{Math.round(target).toLocaleString("pt-BR")} {unit}
        </span>
      </strong>
      <span className="text-xs font-semibold text-muted-foreground">
        {label} · {Math.round(pct * 100)}%
      </span>
    </div>
  );
}

export function DailyNutritionPanel({ data }: { data: DailyNutrition }) {
  const { total, target, objective, loaded } = data;
  return (
    <section
      className="nv-scan min-w-0 border border-border bg-card p-3.5 shadow-card"
      aria-label="Nutrição de hoje"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <UtensilsCrossed size={20} className="text-emerald-500" /> Nutrição de hoje
          </h3>
          <p className="text-sm text-muted-foreground">
            Calculado automaticamente a partir das refeições e líquidos que você registrou.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-700 to-lime-500 px-3 py-1.5 text-xs font-bold text-white">
          <Target size={14} /> {objectiveLabel(objective)}
        </span>
      </div>
      {!loaded ? (
        <div className="mt-4 h-40 animate-pulse rounded-2xl bg-muted" />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Ring
              value={total.kcal}
              target={target.kcal}
              label="Calorias"
              unit="kcal"
              color="#f97316"
              icon={Flame}
            />
            <Ring
              value={total.protein}
              target={target.protein}
              label="Proteínas"
              unit="g"
              color={MACRO_COLORS.protein}
              icon={Beef}
            />
            <Ring
              value={total.carbs}
              target={target.carbs}
              label="Carboidratos"
              unit="g"
              color={MACRO_COLORS.carbs}
              icon={Wheat}
            />
            <Ring
              value={total.fat}
              target={target.fat}
              label="Gorduras"
              unit="g"
              color={MACRO_COLORS.fat}
              icon={Droplet}
            />
          </div>
          <p className="mt-4 flex gap-2 border-l-2 border-emerald-500 bg-emerald-500/10 px-3 py-2 text-[13px] font-medium text-emerald-800 dark:text-emerald-200">
            <Sparkles size={18} className="mt-0.5 shrink-0" />
            {goalAdvice(objective, total, target)}
          </p>
        </>
      )}
    </section>
  );
}
