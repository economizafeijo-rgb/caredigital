/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";
import {
  nutritionSources,
  recipeFits,
  recipes,
  recipeTotals,
  type Recipe,
} from "@/lib/nutrition-catalog";
import { CookingTimer } from "./CookingTimer";
import { useDailyNutrition } from "./DailyNutritionPanel";
import { NutrientGuide } from "./NutrientGuide";
import { NutritionCalculator } from "./NutritionCalculator";
import { goalOptions, PreferencesSheet, useNutritionPrefs } from "./NutritionPreferences";
import { RecipeList, RecipeSheet, slotLabel } from "./RecipeViews";
import { WeekMenu } from "./WeekMenu";
import { Pane, revealElement } from "./WindowDeck";

type Props = { patientId: string; ownerId: string; onLogged?: () => void };
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");

/** Cardápios e dietas: calculadora, semana, receitas, tempo de preparo e guia. */
export function ClientNutritionStudio({ patientId, ownerId, onLogged }: Props) {
  const dialog = useDialog();
  const nutrition = useDailyNutrition(patientId, ownerId, 0);
  const { prefs, setPrefs, loaded, error } = useNutritionPrefs(patientId, ownerId);
  const [editing, setEditing] = useState(false);
  const [foodId, setFoodId] = useState("pirarucu");
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [busy, setBusy] = useState(false);
  const calculator = useRef<HTMLDivElement>(null);
  const options = useMemo(
    () => recipes.filter((r) => recipeFits(r, prefs.goal, prefs.sensitive, prefs.avoided)),
    [prefs.goal, prefs.sensitive, prefs.avoided],
  );
  const goal = goalOptions.find((g) => g.value === prefs.goal)!;
  const { target } = nutrition;
  const limits = [
    prefs.sensitive && "estômago sensível",
    prefs.avoided.length > 0 &&
      `${prefs.avoided.length} ${prefs.avoided.length === 1 ? "ingrediente evitado" : "ingredientes evitados"}`,
  ].filter(Boolean);

  async function register(r: Recipe) {
    if (busy) return;
    const name = slotLabel[r.slot];
    if (
      !(await dialog.confirm(
        "Registrar no seu dia?",
        `${r.title}, 1 porção: ${n0(recipeTotals(r).kcal)} kcal em ${name.toLowerCase()}.`,
        false,
        "Registrar",
      ))
    )
      return;
    setBusy(true);
    const res = await (supabase as any).rpc("care_save_food_meal", {
      p_patient_id: patientId,
      p_name: name,
      p_items: r.ingredients.map(([id, grams]) => ({ id, grams })),
      p_request_id: crypto.randomUUID(),
      p_replace_id: null,
    });
    setBusy(false);
    if (res.error || !res.data?.id) {
      dialog.notify(
        `Não foi possível registrar: ${res.error?.message ?? "tente de novo."}`,
        "danger",
      );
      return;
    }
    setRecipe(null);
    dialog.notify(`${r.title} registrado no seu dia.`);
    nutrition.refresh();
    onLogged?.();
  }

  return (
    <section
      aria-label="Cardápios e dietas"
      className="nutrition-studio grid min-w-0 gap-3 text-foreground"
    >
      <div className="flex min-w-0 items-center justify-between gap-x-4 gap-y-2 sm:flex-wrap">
        <p className="min-w-0 text-[13px] leading-relaxed text-muted-foreground">
          <b className="text-sm text-foreground">{goal.label}</b>
          <span className="tabular-nums max-sm:hidden">
            {" "}
            com meta de {n0(target.kcal)} kcal, {n0(target.protein)} g de proteína,{" "}
            {n0(target.carbs)} g de carboidrato e {n0(target.fat)} g de gordura por dia
            {limits.length > 0 && `. Restrições: ${limits.join(" e ")}`}.
          </span>
        </p>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setEditing(true)}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3.5 text-[13px] font-semibold hover:bg-muted"
        >
          <SlidersHorizontal size={15} /> Objetivo e preferências
        </button>
      </div>

      <Pane tab="Calculadora">
        <div ref={calculator}>
          <NutritionCalculator
            patientId={patientId}
            nutrition={nutrition}
            foodId={foodId}
            onFood={setFoodId}
            onLogged={onLogged}
          />
        </div>
      </Pane>
      <Pane tab="Cardápio da semana">
        <WeekMenu
          patientId={patientId}
          options={options}
          goal={prefs.goal}
          target={target}
          onOpen={setRecipe}
        />
      </Pane>
      <Pane tab="Receitas">
        <RecipeList recipes={options} onOpen={setRecipe} />
      </Pane>
      <Pane tab="Tempo de preparo">
        <CookingTimer patientId={patientId} />
      </Pane>
      <Pane tab="Guia de nutrientes">
        <NutrientGuide
          key={loaded ? "perfil" : "padrao"}
          objective={prefs.goal}
          weightKg={Number(prefs.weight.replace(",", ".")) || null}
          kcal={nutrition.loaded ? target.kcal : null}
          onFood={(id) => {
            setFoodId(id);
            if (calculator.current) revealElement(calculator.current, "start");
          }}
          sources={nutritionSources}
        />
      </Pane>

      {recipe && (
        <RecipeSheet
          key={recipe.id}
          recipe={recipe}
          busy={busy}
          onClose={() => setRecipe(null)}
          onRegister={(r) => void register(r)}
        />
      )}
      {editing && (
        <PreferencesSheet
          patientId={patientId}
          ownerId={ownerId}
          initial={prefs}
          canSave={loaded}
          loadError={error}
          estimate={target}
          onClose={() => setEditing(false)}
          onSaved={(p) => {
            setPrefs(p);
            setEditing(false);
            nutrition.refresh();
          }}
        />
      )}
    </section>
  );
}
