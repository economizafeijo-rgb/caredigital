/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { shortFood } from "@/lib/day-plate";
import { useDialog } from "@/lib/dialog";
import {
  ingredientById,
  nutritionSources,
  recipeFits,
  recipes,
  recipeTotals,
  type Recipe,
} from "@/lib/nutrition-catalog";
import { saveFoodMeal } from "@/lib/food-save";
import { CookingTimer } from "./CookingTimer";
import { PlanDay, PlanOverview, PlanPicker, useDietPlan } from "./DietPlan";
import { PillTabs } from "./PillTabs";
import { useDailyNutrition } from "./DailyNutritionPanel";
import { NutrientGuide } from "./NutrientGuide";
import { NutritionCalculator, type TrayItem } from "./NutritionCalculator";
import { PreferencesSheet, useNutritionPrefs } from "./NutritionPreferences";
import { RecipeList, RecipeSheet, slotLabel } from "./RecipeViews";
import { WeekMenu } from "./WeekMenu";
import { Pane, revealElement } from "./WindowDeck";

type Props = { patientId: string; ownerId: string; revision?: number; onLogged?: () => void };
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");

/** Dietas e cardápios: um plano escolhido vale para alimentos, prato, cardápio e receitas. */
export function ClientNutritionStudio({ patientId, ownerId, revision = 0, onLogged }: Props) {
  const dialog = useDialog();
  const nutrition = useDailyNutrition(patientId, ownerId, revision);
  const plan = useDietPlan(patientId, ownerId, revision);
  const [tray, setTray] = useState<TrayItem[]>([]);
  const [menu, setMenu] = useState<"dia" | "semana">("dia");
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
  const { target } = nutrition;
  const openFood = (id: string) => {
    setFoodId(id);
    if (calculator.current) revealElement(calculator.current, "start");
  };

  /** Confirma, grava a refeição e atualiza o dia em toda a plataforma. */
  async function save(name: string, title: string, detail: string, items: [string, number][]) {
    if (busy) return;
    if (!(await dialog.confirm("Registrar no seu dia?", detail, false, "Registrar"))) return;
    setBusy(true);
    const res = await saveFoodMeal({
      p_patient_id: patientId,
      p_name: name,
      p_items: items.map(([id, grams]) => ({ id, grams })),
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
    dialog.notify(`${title} registrado no seu dia.`);
    nutrition.refresh();
    window.dispatchEvent(new Event("nv-intake-changed"));
    onLogged?.();
  }

  return (
    <section
      aria-label="Dietas e cardápios"
      className="nutrition-studio grid min-w-0 gap-3 text-foreground"
    >
      <Pane tab="Meu plano|Cardápio">
        <PlanPicker plan={plan} onPreferences={() => setEditing(true)} />
      </Pane>

      <Pane tab="Meu plano">
        <PlanOverview plan={plan} onFood={openFood} />
      </Pane>
      <Pane tab="Alimentos">
        <div ref={calculator}>
          <NutritionCalculator
            patientId={patientId}
            nutrition={nutrition}
            guide={plan.guide}
            tray={tray}
            onTray={setTray}
            foodId={foodId}
            onFood={setFoodId}
            onLogged={onLogged}
          />
        </div>
      </Pane>
      <Pane tab="Cardápio">
        <div className="grid min-w-0 gap-3">
          <PillTabs
            value={menu}
            onChange={setMenu}
            label="Cardápio"
            className="justify-self-start [&_button]:!h-9 [&_button]:!text-[13px]"
            options={[
              { value: "dia", label: "Exemplo do plano" },
              { value: "semana", label: "Minha semana" },
            ]}
          />
          {menu === "dia" ? (
            <PlanDay
              guide={plan.guide}
              busy={busy}
              onFood={openFood}
              onAdjust={(meal) => {
                setTray(
                  meal.items.flatMap(([id, grams]) => {
                    const food = ingredientById.get(id);
                    return food ? [{ food, grams }] : [];
                  }),
                );
                openFood(meal.items[0]![0]);
              }}
              onEat={(meal) =>
                void save(
                  meal.name,
                  meal.name,
                  `${meal.name}: ${meal.items
                    .map(([id, g]) => `${g} g de ${shortFood(ingredientById.get(id)?.name ?? id)}`)
                    .join(", ")}.`,
                  meal.items,
                )
              }
            />
          ) : (
            <WeekMenu
              patientId={patientId}
              options={options}
              goal={prefs.goal}
              target={target}
              onOpen={setRecipe}
            />
          )}
        </div>
      </Pane>
      <Pane tab="Receitas">
        <div className="grid min-w-0 gap-3">
          <RecipeList recipes={options} onOpen={setRecipe} />
          <section aria-label="Tempo de preparo" className="min-w-0">
            <CookingTimer patientId={patientId} />
          </section>
        </div>
      </Pane>
      <Pane tab="Nutrientes">
        <NutrientGuide
          key={loaded ? "perfil" : "padrao"}
          objective={prefs.goal}
          weightKg={Number(prefs.weight.replace(",", ".")) || null}
          kcal={nutrition.loaded ? target.kcal : null}
          onFood={openFood}
          sources={nutritionSources}
        />
      </Pane>

      {recipe && (
        <RecipeSheet
          key={recipe.id}
          recipe={recipe}
          busy={busy}
          onClose={() => setRecipe(null)}
          onRegister={(r) =>
            void save(
              slotLabel[r.slot],
              r.title,
              `${r.title}, 1 porção: ${n0(recipeTotals(r).kcal)} kcal em ${slotLabel[r.slot].toLowerCase()}.`,
              r.ingredients.map(([id, grams]) => [id, grams]),
            )
          }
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
