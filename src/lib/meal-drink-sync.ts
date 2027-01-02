/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import { isDrinkId, liquidKindOf } from "./drink-detect";
import { ingredientById } from "./nutrition-catalog";
import type { DrinkLink } from "./meal-drink-copy";

const clamp = (ml: number) => Math.min(1500, Math.max(10, Math.round(ml)));
const drinkName = (id: string) => ingredientById.get(id)?.name.split(",")[0].trim() ?? "Bebida";

export type DrinkChange =
  | { type: "update"; id: string; name: string; ml: number }
  | { type: "delete"; id: string }
  | { type: "add"; name: string; ml: number };

/**
 * O que muda na hidratação quando a refeição é editada: o suco com outra quantidade é atualizado,
 * o que saiu do prato sai de lá e o que entrou é somado.
 */
export function drinkChanges(
  copies: DrinkLink[],
  before: { id: string }[],
  after: { id: string; grams: number }[],
  timeChanged: boolean,
): DrinkChange[] {
  const left = after.filter((f) => isDrinkId(f.id));
  const out: DrinkChange[] = [];
  for (const c of copies) {
    const at = left.findIndex((f) => f.id === c.foodId);
    if (at < 0) {
      out.push({ type: "delete", id: c.id });
      continue;
    }
    const ml = clamp(left.splice(at, 1)[0].grams);
    if (ml !== c.ml || timeChanged)
      out.push({ type: "update", id: c.id, name: drinkName(c.foodId), ml });
  }
  for (const f of left)
    // Já estava na refeição sem cópia (a pessoa apagou na hidratação): não volta sozinho.
    if (f.grams >= 10 && !before.some((b) => b.id === f.id))
      out.push({ type: "add", name: drinkName(f.id), ml: clamp(f.grams) });
  return out;
}

const call = async (fn: string, args: Record<string, unknown>) => {
  const { error } = await (supabase as any).rpc(fn, args);
  if (error) throw error;
};
const logDrink = (patientId: string, kind: string, name: string, ml: number, at: string) =>
  call("care_log_unscheduled_intake", {
    p_patient_id: patientId,
    p_kind: kind,
    p_description: name,
    p_amount_ml: ml,
    p_request_id: crypto.randomUUID(),
    p_consumed_at: at,
  });
export const deleteIntake = (patientId: string, type: string, id: string) =>
  call("care_delete_intake_entry", { p_patient_id: patientId, p_entry_type: type, p_entry_id: id });

/** Leva para a hidratação a edição feita na refeição. */
export async function syncMealDrinks(patientId: string, changes: DrinkChange[], at: string) {
  for (const c of changes) {
    if (c.type === "delete") await deleteIntake(patientId, "beverage", c.id);
    else if (c.type === "add") await logDrink(patientId, liquidKindOf(c.name), c.name, c.ml, at);
    else
      await call("care_update_intake_entry", {
        p_patient_id: patientId,
        p_entry_type: "beverage",
        p_entry_id: c.id,
        p_description: c.name,
        p_amount_ml: c.ml,
        p_consumed_at: at,
      });
  }
}

/** Salva a bebida. Se virou outro tipo (café que era água), entra como nova e a antiga sai. */
export async function saveDrink(
  patientId: string,
  was: { id: string; kind: string; water?: boolean },
  now: { name: string; kind: string; ml: number; at: string },
) {
  const type = was.water ? "water" : "beverage";
  if (was.kind === now.kind)
    return call("care_update_intake_entry", {
      p_patient_id: patientId,
      p_entry_type: type,
      p_entry_id: was.id,
      p_description: was.water ? null : now.name,
      p_amount_ml: now.ml,
      p_consumed_at: now.at,
    });
  await logDrink(patientId, now.kind, now.name, now.ml, now.at);
  await deleteIntake(patientId, type, was.id);
}
