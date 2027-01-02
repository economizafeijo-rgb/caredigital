/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useDialog } from "@/lib/dialog";
import { unlockMeal } from "@/lib/meal-lock";
import { deleteIntake } from "@/lib/meal-drink-sync";
import { ensureUnlocked } from "@/lib/record-lock";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { DrinkEditDialog } from "./DrinkEditDialog";
import { MealEditDialog } from "./MealEditDialog";

type Entry = DailyNutrition["entries"][number];

/** Edita e exclui qualquer registro do dia: refeição, bebida, água ou porção da biblioteca. */
export function useEntryActions({
  patientId,
  refresh,
  entries,
  waters = [],
}: Pick<DailyNutrition, "patientId" | "refresh" | "entries"> & Partial<DailyNutrition>) {
  const dialogs = useDialog();
  const { confirm, prompt, notify } = dialogs;
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  /** Bebidas salvas junto com a refeição: mudam de horário com ela. */
  const together = (meal: Entry) =>
    [...entries, ...waters].filter(
      (e) =>
        e.entryType === "beverage" &&
        e.entryId &&
        Math.abs(Date.parse(e.at) - Date.parse(meal.at)) <= 120_000,
    );

  async function editPortion(entry: Entry) {
    const value = await prompt(
      "Editar porção",
      "Informe a nova quantidade em gramas",
      "",
      String(entry.grams ?? ""),
    );
    if (value === null) return;
    setBusy(true);
    try {
      const grams = Number(value.replace(",", "."));
      if (!Number.isFinite(grams) || grams < 1 || grams > 2000)
        throw new Error("Informe entre 1 e 2.000 g.");
      const result = await (supabase as any).rpc("care_update_food_portion", {
        p_entry_id: entry.entryId,
        p_grams: grams,
        p_verified: true,
      });
      if (result.error) throw result.error;
      notify?.("Registro alterado com sucesso.");
      refresh();
    } catch (error) {
      await confirm(
        "Não foi possível editar",
        error instanceof Error ? error.message : "Confira o registro e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function edit(entry: Entry) {
    if (!entry.entryId || !entry.entryType || busy) return;
    const drink = entry.entryType === "beverage";
    if (!(await unlockMeal(dialogs, entry.at, drink ? "bebida" : "refeição"))) return;
    if (entry.entryType === "food") await editPortion(entry);
    else setEditing(entry);
  }
  async function remove(entry: Entry) {
    if (!entry.entryId || !entry.entryType || busy) return;
    if (!(await ensureUnlocked(entry.at, prompt, notify))) return;
    const copies = entry.copies ?? [];
    if (
      !(await confirm(
        "Excluir registro",
        `O registro será removido${copies.length ? ", com a bebida dele na hidratação," : ""} e as métricas serão recalculadas. Deseja continuar?`,
        true,
      ))
    )
      return;
    setBusy(true);
    try {
      if (entry.entryType === "food") {
        const result = await (supabase as any).rpc("care_delete_food_portion", {
          p_entry_id: entry.entryId,
          p_verified: true,
        });
        if (result.error) throw result.error;
      } else {
        await deleteIntake(patientId, entry.water ? "water" : entry.entryType, entry.entryId);
        for (const c of copies) await deleteIntake(patientId, "beverage", c.id);
      }
      notify?.("Registro excluído. Métricas recalculadas.");
    } catch (error) {
      await confirm(
        "Não foi possível excluir",
        error instanceof Error ? error.message : "Confira o registro e tente novamente.",
      );
    } finally {
      setBusy(false);
      refresh();
    }
  }
  const close = () => setEditing(null);
  const dialog = !editing ? null : editing.entryType === "beverage" ? (
    <DrinkEditDialog
      drink={editing}
      patientId={patientId}
      onClose={close}
      onSaved={refresh}
      onDelete={() => {
        close();
        void remove(editing);
      }}
    />
  ) : (
    <MealEditDialog
      meal={editing}
      drinks={together(editing)}
      patientId={patientId}
      onClose={close}
      onSaved={refresh}
    />
  );
  return { edit, remove, dialog };
}
