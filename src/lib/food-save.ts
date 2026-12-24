/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import { ingredients, type Ingredient } from "./nutrition-catalog";

type Item = { id: string; grams: number };
type Reply = { data: any; error: { message: string; code?: string } | null };

/**
 * Alimentos que já vêm no aplicativo mas ainda não chegaram à tabela do banco viram um alimento
 * pessoal com os mesmos valores, para o registro nunca ser recusado. Devolve os ids que valem no
 * banco, ou `null` quando não havia nada a trocar.
 */
async function knownIds(patientId: string, ids: string[]): Promise<Map<string, string> | null> {
  const db = supabase as any;
  const wanted = [...new Set(ids)];
  const found: Reply = await db.from("care_food_catalog").select("id").in("id", wanted);
  if (found.error) return null;
  const has = new Set((found.data ?? []).map((r: { id: string }) => r.id));
  const missing = wanted
    .filter((id) => !has.has(id))
    .map((id) => ingredients.find((f) => f.id === id));
  if (!missing.length || missing.some((f) => !f || f.kcal === null)) return null;
  const own: Reply = await db
    .from("care_food_catalog")
    .select("id,name,flags")
    .eq("owner_patient_id", patientId);
  if (own.error) return null;
  const map = new Map<string, string>();
  for (const f of missing as Ingredient[]) {
    const had = (own.data ?? []).find(
      (r: any) => r.name === f.name && !(r.flags ?? []).includes("arquivado"),
    );
    if (had) {
      map.set(f.id, had.id);
      continue;
    }
    const made: Reply = await db.rpc("care_create_custom_food", {
      p_patient_id: patientId,
      p_name: f.name,
      p_group: f.group,
      p_kcal: f.kcal,
      p_protein: f.protein ?? 0,
      p_carbs: f.carbs ?? 0,
      p_fat: f.fat ?? 0,
      p_fiber: f.fiber ?? 0,
    });
    if (made.error || !made.data) return null;
    map.set(f.id, String(made.data));
  }
  return map;
}

/** Registra uma porção no dia da pessoa. */
export async function logFoodPortion(args: {
  p_patient_id: string;
  p_food_id: string;
  p_grams: number;
  p_request_id: string;
}): Promise<Reply> {
  const send = (id: string): Promise<Reply> =>
    (supabase as any).rpc("care_log_food_portion", { ...args, p_food_id: id });
  const first = await send(args.p_food_id);
  if (!first.error) return first;
  const id = (await knownIds(args.p_patient_id, [args.p_food_id]))?.get(args.p_food_id);
  return id ? send(id) : first;
}

/** Registra (ou corrige) uma refeição com vários alimentos. */
export async function saveFoodMeal(args: {
  p_patient_id: string;
  p_name: string;
  p_items: Item[];
  p_request_id: string;
  p_replace_id: string | null;
}): Promise<Reply> {
  const send = (items: Item[]): Promise<Reply> =>
    (supabase as any).rpc("care_save_food_meal", { ...args, p_items: items });
  const first = await send(args.p_items);
  if (!first.error) return first;
  const map = await knownIds(
    args.p_patient_id,
    args.p_items.map((i) => i.id),
  );
  return map ? send(args.p_items.map((i) => ({ ...i, id: map.get(i.id) ?? i.id }))) : first;
}

/** Junta à tabela do banco os alimentos do aplicativo que ela ainda não tem, sem repetir nomes. */
export function withLocalFoods(rows: Ingredient[], archived: string[] = []): Ingredient[] {
  const ids = new Set([...rows.map((r) => r.id), ...archived]);
  const local = ingredients.filter((f) => f.kcal !== null && !ids.has(f.id));
  const names = new Set(local.map((f) => f.name));
  // A cópia pessoal criada para gravar dá lugar ao original.
  return [...rows.filter((r) => !(r.id.startsWith("u_") && names.has(r.name))), ...local].sort(
    (a, b) => a.name.localeCompare(b.name, "pt-BR"),
  );
}
